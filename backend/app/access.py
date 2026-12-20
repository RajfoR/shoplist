import uuid

from fastapi import HTTPException, status
from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models import Item, ListMember, ShoppingList


def not_found() -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, "Not found")


async def is_member(session: AsyncSession, list_id: uuid.UUID, user_id: uuid.UUID) -> bool:
    stmt = select(exists().where(ListMember.list_id == list_id, ListMember.user_id == user_id))
    return bool(await session.scalar(stmt))


async def get_list_for_member(
    session: AsyncSession, list_id: uuid.UUID, user_id: uuid.UUID
) -> ShoppingList:
    stmt = (
        select(ShoppingList)
        .join(ListMember, ListMember.list_id == ShoppingList.id)
        .where(ShoppingList.id == list_id, ListMember.user_id == user_id)
    )
    shopping_list = await session.scalar(stmt)
    if shopping_list is None:
        raise not_found()
    return shopping_list


async def get_item_for_member(
    session: AsyncSession, item_id: uuid.UUID, user_id: uuid.UUID, *, deleted: bool = False
) -> Item:
    """Produkt do zmiany, zablokowany do końca transakcji.

    Wszystkie miejsca, które to wołają, zmieniają produkt. FOR UPDATE sprawia, że dwie
    równoczesne zmiany tego samego produktu idą po kolei: druga czeka na commit pierwszej
    i widzi jej `version`, więc wersje nie powtarzają się (klient odrzuca równe lub starsze).
    """
    stmt = (
        select(Item)
        .join(ListMember, ListMember.list_id == Item.list_id)
        .where(Item.id == item_id, ListMember.user_id == user_id)
        # Produkt w koszu jest dla zwykłych operacji jak usunięty (404);
        # widzi go tylko przywracanie.
        .where(Item.deleted_at.is_not(None) if deleted else Item.deleted_at.is_(None))
        .with_for_update(of=Item)
    )
    item = await session.scalar(stmt)
    if item is None:
        raise not_found()
    return item
