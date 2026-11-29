import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import get_item_for_member, not_found
from app.auth import current_user
from app.db import get_session
from app.models import Item, User
from app.photos import MAX_UPLOAD_BYTES, InvalidPhoto, delete_photo, photo_path, save_photo
from app.ratelimit import PHOTO_LIMIT, limiter, user_or_ip
from app.realtime import manager
from app.routers.lists import touch_list
from app.schemas import ItemOut

router = APIRouter(tags=["photos"])


async def _publish_update(session: AsyncSession, item: Item, user: User) -> ItemOut:
    item.version += 1
    await touch_list(session, item.list_id)
    await session.commit()
    out = ItemOut.model_validate(item)
    # Zdjęcie to zwykła zmiana produktu: inni dostają item.updated i od razu widzą miniaturę.
    await manager.publish(item.list_id, "item.updated", out, user.id)
    return out


@router.put("/items/{item_id}/photo", response_model=ItemOut)
@limiter.limit(PHOTO_LIMIT, key_func=user_or_ip)
async def upload_photo(
    request: Request,
    item_id: uuid.UUID,
    file: UploadFile,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ItemOut:
    item = await get_item_for_member(session, item_id, user.id)

    # Czytamy o 1 bajt więcej niż limit: jeśli się udało, plik jest za duży.
    data = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status.HTTP_413_CONTENT_TOO_LARGE, "Zdjęcie jest za duże (max 10 MB)")
    try:
        key = await save_photo(data)
    except InvalidPhoto:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "To nie jest zdjęcie (JPEG, PNG, WebP…)"
        ) from None

    old_key, item.photo = item.photo, key
    try:
        out = await _publish_update(session, item, user)
    except Exception:
        delete_photo(key)  # zapis w bazie się nie udał: nie zostawiamy osieroconego pliku
        raise
    delete_photo(old_key)  # stare zdjęcie usuwamy dopiero po udanym zapisie nowego
    return out


@router.delete("/items/{item_id}/photo", response_model=ItemOut)
async def remove_photo(
    item_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ItemOut:
    item = await get_item_for_member(session, item_id, user.id)
    old_key, item.photo = item.photo, None
    out = await _publish_update(session, item, user)
    delete_photo(old_key)
    return out


@router.get("/photos/{key}", include_in_schema=False)
async def get_photo(key: str) -> FileResponse:
    # Bez logowania: <img src> nie wyśle nagłówka Authorization. Chroni nas to, że adresu
    # nie da się zgadnąć (128 losowych bitów), tak jak link zaproszenia do listy.
    path = photo_path(key)
    if path is None or not path.is_file():
        raise not_found()
    return FileResponse(
        path,
        media_type="image/jpeg",
        # Nazwa pliku jest unikalna i nigdy się nie zmienia, więc przeglądarka może go
        # trzymać w pamięci podręcznej „na zawsze”.
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
