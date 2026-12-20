import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import get_item_for_member
from app.auth import current_user
from app.db import get_session
from app.models import Item, User, utcnow
from app.realtime import manager
from app.routers.lists import learn_correction, touch_list
from app.schemas import ItemOut, ItemUpdate

router = APIRouter(tags=["items"])


@router.patch("/items/{item_id}", response_model=ItemOut)
async def update_item(
    item_id: uuid.UUID,
    body: ItemUpdate,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ItemOut:
    item = await get_item_for_member(session, item_id, user.id)
    old_name = item.name
    changes = body.model_dump(exclude_unset=True)
    if "name" in changes and changes["name"] is not None:
        item.name = changes["name"].strip()
    if "quantity" in changes:
        item.quantity = changes["quantity"].strip() if changes["quantity"] else None
    if changes.get("category") is not None:
        item.category = changes["category"]
    if "checked" in changes and changes["checked"] is not None:
        item.checked = changes["checked"]
    item.version += 1
    await touch_list(session, item.list_id)
    if "name" in changes or "category" in changes:
        await learn_correction(session, old_name, item)
    await session.commit()
    out = ItemOut.model_validate(item)
    await manager.publish(item.list_id, "item.updated", out, user.id)
    return out


# Jak długo usunięty produkt czeka w koszu na „Cofnij”. Toast pokazuje się 5 s,
# zapas jest na wolne łącze i na to, że ktoś kliknie w ostatniej chwili.
TRASH_TTL = timedelta(minutes=10)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_item(
    item_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    """Do kosza: u wszystkich znika od razu, a przez TRASH_TTL można go przywrócić."""
    item = await get_item_for_member(session, item_id, user.id)
    list_id = item.list_id
    now = utcnow()
    item.deleted_at = now
    item.version += 1
    # Przy okazji sprzątamy stary kosz tej listy (zdjęcia usuwa baza: ON DELETE CASCADE).
    await session.execute(
        delete(Item).where(Item.list_id == list_id, Item.deleted_at < now - TRASH_TTL)
    )
    await touch_list(session, list_id)
    await session.commit()
    await manager.publish(list_id, "item.deleted", {"id": str(item_id)}, user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/items/{item_id}/restore", response_model=ItemOut)
async def restore_item(
    item_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ItemOut:
    """„Cofnij”: produkt wraca u wszystkich, ze zdjęciem i wszystkimi danymi."""
    item = await get_item_for_member(session, item_id, user.id, deleted=True)
    if item.deleted_at is not None and item.deleted_at < utcnow() - TRASH_TTL:
        raise HTTPException(status.HTTP_410_GONE, "Too late to restore")
    item.deleted_at = None
    item.version += 1
    await touch_list(session, item.list_id)
    await session.commit()
    out = ItemOut.model_validate(item)
    await manager.publish(item.list_id, "item.restored", out, user.id)
    return out
