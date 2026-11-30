import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, UploadFile, status
from sqlalchemy import delete, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.access import get_item_for_member, not_found
from app.auth import current_user
from app.db import get_session
from app.models import Item, Photo, User
from app.photos import MAX_UPLOAD_BYTES, InvalidPhoto, new_key, process_photo, valid_key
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
        jpeg = await process_photo(data)
    except InvalidPhoto:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "To nie jest zdjęcie (JPEG, PNG, WebP…)"
        ) from None

    # Nowe zdjęcie, usunięcie starego i zmiana produktu w jednej transakcji:
    # albo wszystko się zapisze, albo nic (nie ma osieroconych zdjęć).
    key = new_key()
    session.add(Photo(key=key, item_id=item.id, data=jpeg))
    await _drop_photo(session, item.photo)
    item.photo = key
    return await _publish_update(session, item, user)


async def _drop_photo(session: AsyncSession, key: str | None) -> None:
    if key:
        await session.execute(delete(Photo).where(Photo.key == key))


@router.delete("/items/{item_id}/photo", response_model=ItemOut)
async def remove_photo(
    item_id: uuid.UUID,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> ItemOut:
    item = await get_item_for_member(session, item_id, user.id)
    await _drop_photo(session, item.photo)
    item.photo = None
    return await _publish_update(session, item, user)


@router.get("/photos/{key}", include_in_schema=False)
async def get_photo(key: str, session: AsyncSession = Depends(get_session)) -> Response:
    # Bez logowania: <img src> nie wyśle nagłówka Authorization. Chroni nas to, że adresu
    # nie da się zgadnąć (128 losowych bitów), tak jak link zaproszenia do listy.
    if not valid_key(key):
        raise not_found()
    data = await session.scalar(select(Photo.data).where(Photo.key == key))
    if data is None:
        raise not_found()
    return Response(
        data,
        media_type="image/jpeg",
        # Klucz jest unikalny, a zdjęcie pod nim nigdy się nie zmienia (nowe = nowy klucz),
        # więc przeglądarka może je trzymać w pamięci podręcznej „na zawsze”.
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )
