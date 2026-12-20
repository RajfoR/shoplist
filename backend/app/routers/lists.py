import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import delete, func, select, update
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.access import get_list_for_member, is_member, not_found
from app.auth import current_user
from app.db import get_session
from app.models import Item, ItemHistory, ListMember, ShoppingList, User, utcnow
from app.ratelimit import ADD_ITEM_LIMIT, limiter, user_or_ip
from app.realtime import manager
from app.routers.ws import CLOSE_NOT_FOUND
from app.schemas import (
    ClearedOut,
    ItemCreate,
    ItemOut,
    JoinIn,
    ListCreate,
    ListDetail,
    ListOut,
    ListSummary,
    ListUpdate,
    ShareTokenOut,
    SuggestionOut,
    UserOut,
)

router = APIRouter(tags=["lists"])

# Ile podpowiedzi oddajemy: wystarczy na chipy i autouzupełnianie, a odpowiedź jest mała.
SUGGESTIONS_LIMIT = 40


async def build_detail(session: AsyncSession, shopping_list: ShoppingList) -> ListDetail:
    items = await session.scalars(
        select(Item)
        .where(Item.list_id == shopping_list.id, Item.deleted_at.is_(None))
        .order_by(Item.created_at, Item.id)
    )
    members = await session.scalars(
        select(User)
        .join(ListMember, ListMember.user_id == User.id)
        .where(ListMember.list_id == shopping_list.id)
        .order_by(ListMember.joined_at)
    )
    return ListDetail(
        **ListOut.model_validate(shopping_list).model_dump(),
        share_token=shopping_list.share_token,
        items=[ItemOut.model_validate(i) for i in items],
        members=[UserOut.model_validate(m) for m in members],
    )


async def touch_list(session: AsyncSession, list_id: uuid.UUID) -> None:
    await session.execute(
        update(ShoppingList).where(ShoppingList.id == list_id).values(updated_at=utcnow())
    )


@router.get("/lists", response_model=list[ListSummary])
async def my_lists(
    user: User = Depends(current_user), session: AsyncSession = Depends(get_session)
) -> list[ListSummary]:
    # Liczniki liczy baza w podzapytaniach skorelowanych: jedno zapytanie zamiast N+1.
    # correlate(ShoppingList): podzapytanie odnosi się do listy z zapytania głównego.
    members = aliased(ListMember)
    item_count = (
        select(func.count())
        .select_from(Item)
        .where(Item.list_id == ShoppingList.id, Item.deleted_at.is_(None))
        .correlate(ShoppingList)
        .scalar_subquery()
    )
    checked_count = (
        select(func.count())
        .select_from(Item)
        .where(Item.list_id == ShoppingList.id, Item.checked.is_(True), Item.deleted_at.is_(None))
        .correlate(ShoppingList)
        .scalar_subquery()
    )
    member_count = (
        select(func.count())
        .select_from(members)
        .where(members.list_id == ShoppingList.id)
        .correlate(ShoppingList)
        .scalar_subquery()
    )
    rows = await session.execute(
        select(ShoppingList, item_count, checked_count, member_count)
        .join(ListMember, ListMember.list_id == ShoppingList.id)
        .where(ListMember.user_id == user.id)
        .order_by(ShoppingList.updated_at.desc())
    )
    return [
        ListSummary(
            **ListOut.model_validate(sl).model_dump(),
            item_count=items,
            checked_count=checked,
            member_count=n_members,
        )
        for sl, items, checked, n_members in rows
    ]


@router.post("/lists", response_model=ListDetail, status_code=status.HTTP_201_CREATED)
async def create_list(
    body: ListCreate,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ListDetail:
    shopping_list = ShoppingList(
        name=body.name.strip(), owner_id=user.id, share_token=secrets.token_urlsafe(16)
    )
    session.add(shopping_list)
    await session.flush()
    session.add(ListMember(list_id=shopping_list.id, user_id=user.id))
    await session.commit()
    return await build_detail(session, shopping_list)


@router.post("/lists/join", response_model=ListDetail)
async def join_list(
    body: JoinIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ListDetail:
    shopping_list = await session.scalar(
        select(ShoppingList).where(ShoppingList.share_token == body.share_token)
    )
    if shopping_list is None:
        raise not_found()
    if not await is_member(session, shopping_list.id, user.id):
        session.add(ListMember(list_id=shopping_list.id, user_id=user.id))
        await session.commit()
        await manager.publish(
            shopping_list.id, "member.joined", UserOut.model_validate(user), user.id
        )
    return await build_detail(session, shopping_list)


@router.get("/lists/{list_id}", response_model=ListDetail)
async def get_list(
    list_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ListDetail:
    shopping_list = await get_list_for_member(session, list_id, user.id)
    return await build_detail(session, shopping_list)


@router.patch("/lists/{list_id}", response_model=ListOut)
async def rename_list(
    list_id: uuid.UUID,
    body: ListUpdate,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ListOut:
    shopping_list = await get_list_for_member(session, list_id, user.id)
    shopping_list.name = body.name.strip()
    await session.commit()
    out = ListOut.model_validate(shopping_list)
    await manager.publish(list_id, "list.updated", out, user.id)
    return out


@router.delete("/lists/{list_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_list(
    list_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    shopping_list = await get_list_for_member(session, list_id, user.id)
    if shopping_list.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the owner can delete the list")
    # Produkty i ich zdjęcia usuwa baza (ON DELETE CASCADE: lista → produkty → zdjęcia).
    await session.delete(shopping_list)
    await session.commit()
    await manager.publish(list_id, "list.deleted", {"id": str(list_id)}, user.id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/lists/{list_id}/share-token", response_model=ShareTokenOut)
async def reset_share_token(
    list_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ShareTokenOut:
    """Właściciel unieważnia stary link/kod QR i dostaje nowy.

    Osoby, które już są na liście, zostają. Stary link od tej chwili daje 404,
    więc np. usunięta osoba nie wróci przez link, który miała wcześniej.
    """
    shopping_list = await get_list_for_member(session, list_id, user.id)
    if shopping_list.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the owner can reset the invite link")
    shopping_list.share_token = secrets.token_urlsafe(16)
    await session.commit()
    out = ShareTokenOut(share_token=shopping_list.share_token)
    await manager.publish(list_id, "list.share_token", out, user.id)
    return out


@router.delete("/lists/{list_id}/members/{member_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_member(
    list_id: uuid.UUID,
    member_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    """Właściciel odbiera komuś dostęp do listy."""
    shopping_list = await get_list_for_member(session, list_id, user.id)
    if shopping_list.owner_id != user.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only the owner can remove members")
    if member_id == user.id:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The owner cannot remove themselves")
    membership = await session.get(ListMember, (list_id, member_id))
    if membership is None:
        raise not_found()
    await session.delete(membership)
    await touch_list(session, list_id)
    await session.commit()
    # Najpierw event (wszyscy, także usuwany, widzą zmianę), potem rozłączenie jego
    # WebSocketów. Kolejne zapytania tej osoby dostaną 404, bo dostęp = członkostwo.
    await manager.publish(list_id, "member.removed", {"user_id": str(member_id)}, user.id)
    await manager.kick(list_id, member_id, CLOSE_NOT_FOUND)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/lists/{list_id}/items", response_model=ItemOut, status_code=status.HTTP_201_CREATED)
@limiter.limit(ADD_ITEM_LIMIT, key_func=user_or_ip)
async def add_item(
    request: Request,
    list_id: uuid.UUID,
    body: ItemCreate,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ItemOut:
    await get_list_for_member(session, list_id, user.id)
    quantity = body.quantity.strip() if body.quantity else None
    item = Item(
        list_id=list_id,
        name=body.name.strip(),
        quantity=quantity,
        category=body.category,
        created_by=user.id,
    )
    if body.id is not None:
        item.id = body.id
    session.add(item)
    try:
        await session.flush()  # konflikt PK wychodzi tutaj, nie dopiero przy commicie
        await touch_list(session, list_id)
        await remember_item(session, item)
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise HTTPException(status.HTTP_409_CONFLICT, "Item id already exists") from None
    out = ItemOut.model_validate(item)
    await manager.publish(list_id, "item.created", out, user.id)
    return out


async def remember_item(session: AsyncSession, item: Item) -> None:
    """Zapisuje produkt w historii listy (UPSERT: nowy wiersz albo uses + 1)."""
    stmt = pg_insert(ItemHistory).values(
        list_id=item.list_id,
        name_key=item.name.strip().lower(),
        name=item.name,
        category=item.category,
        quantity=item.quantity,
        uses=1,
        last_used=utcnow(),
    )
    # ON CONFLICT … DO UPDATE: jedno zapytanie, bez wyścigu „sprawdź, potem wstaw”.
    # Nazwa, kategoria i ilość biorą się z ostatniego dodania (tak, jak użytkownik pisze teraz).
    await session.execute(
        stmt.on_conflict_do_update(
            index_elements=[ItemHistory.list_id, ItemHistory.name_key],
            set_={
                "name": stmt.excluded.name,
                "category": stmt.excluded.category,
                "quantity": stmt.excluded.quantity,
                "uses": ItemHistory.uses + 1,
                "last_used": stmt.excluded.last_used,
            },
        )
    )


async def learn_correction(session: AsyncSession, old_name: str, item: Item) -> None:
    """Poprawka nazwy albo kategorii uczy historię listy.

    Wpis starej nazwy („iphona”) zaczyna wskazywać na poprawioną nazwę i kategorię
    („iPhone”, elektronika), więc następnym razem klient sam to podstawi. Nowa nazwa
    też trafia do historii (bez zwiększania licznika dodań).
    """
    await session.execute(
        update(ItemHistory)
        .where(
            ItemHistory.list_id == item.list_id,
            ItemHistory.name_key == old_name.strip().lower(),
        )
        .values(name=item.name, category=item.category)
    )
    stmt = pg_insert(ItemHistory).values(
        list_id=item.list_id,
        name_key=item.name.strip().lower(),
        name=item.name,
        category=item.category,
        quantity=item.quantity,
        uses=1,
        last_used=utcnow(),
    )
    await session.execute(
        stmt.on_conflict_do_update(
            index_elements=[ItemHistory.list_id, ItemHistory.name_key],
            set_={"name": stmt.excluded.name, "category": stmt.excluded.category},
        )
    )


@router.get("/lists/{list_id}/suggestions", response_model=list[SuggestionOut])
async def suggestions(
    list_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> list[ItemHistory]:
    """Najczęściej kupowane na tej liście (najpierw liczba dodań, potem świeżość)."""
    await get_list_for_member(session, list_id, user.id)
    rows = await session.scalars(
        select(ItemHistory)
        .where(ItemHistory.list_id == list_id)
        .order_by(ItemHistory.uses.desc(), ItemHistory.last_used.desc())
        .limit(SUGGESTIONS_LIMIT)
    )
    return list(rows)


@router.delete("/lists/{list_id}/suggestions", status_code=status.HTTP_204_NO_CONTENT)
async def clear_suggestions(
    list_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> Response:
    """„Wyczyść podpowiedzi”: historia listy od zera (produkty na liście zostają)."""
    await get_list_for_member(session, list_id, user.id)
    await session.execute(delete(ItemHistory).where(ItemHistory.list_id == list_id))
    await session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/lists/{list_id}/clear-checked", response_model=ClearedOut)
async def clear_checked(
    list_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ClearedOut:
    """„Wyczyść kupione”: usuwa wszystkie odhaczone produkty jednym zapytaniem."""
    await get_list_for_member(session, list_id, user.id)
    # DELETE … RETURNING: baza usuwa i od razu zwraca, co usunęła (jedno zapytanie, atomowo).
    # Produkt odhaczony w tej samej chwili przez kogoś innego albo zostanie usunięty w całości,
    # albo wcale; nie ma stanu „w połowie”.
    deleted = (
        await session.execute(
            delete(Item)
            .where(Item.list_id == list_id, Item.checked.is_(True), Item.deleted_at.is_(None))
            .returning(Item.id)
        )
    ).all()
    if deleted:
        await touch_list(session, list_id)
    await session.commit()  # zdjęcia usuniętych produktów znikają przez ON DELETE CASCADE

    ids = [row.id for row in deleted]
    if ids:
        # Jeden event zamiast N razy item.deleted: jedna zmiana u innych i jeden toast.
        await manager.publish(list_id, "items.cleared", {"ids": [str(i) for i in ids]}, user.id)
    return ClearedOut(deleted=ids)
