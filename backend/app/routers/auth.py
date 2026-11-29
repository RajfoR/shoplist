from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.auth import create_token, current_user
from app.db import get_session
from app.models import User
from app.passwords import hash_password, verify_password
from app.schemas import GuestIn, LoginIn, MeOut, RegisterIn, TokenOut, UpgradeIn

router = APIRouter(tags=["auth"])

USERNAME_TAKEN = HTTPException(status.HTTP_409_CONFLICT, "Ta nazwa użytkownika jest zajęta")
# Jeden komunikat na zły login i złe hasło: nie zdradzamy, które konta istnieją.
BAD_CREDENTIALS = HTTPException(status.HTTP_401_UNAUTHORIZED, "Nieprawidłowy login lub hasło")


def token_for(user: User) -> TokenOut:
    return TokenOut(access_token=create_token(user.id), user=MeOut.model_validate(user))


@router.post("/auth/guest", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def create_guest(body: GuestIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    user = User(display_name=body.display_name.strip(), is_guest=True)
    session.add(user)
    await session.commit()
    return token_for(user)


@router.post("/auth/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
async def register(body: RegisterIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    user = User(
        display_name=body.display_name.strip(),
        username=body.username.lower(),
        password_hash=await hash_password(body.password),
        is_guest=False,
    )
    session.add(user)
    try:
        await session.commit()
    except IntegrityError:
        # Unikalność sprawdza baza (UNIQUE), a nie wcześniejszy SELECT: przy dwóch
        # rejestracjach w tej samej chwili SELECT przepuściłby obie.
        await session.rollback()
        raise USERNAME_TAKEN from None
    return token_for(user)


@router.post("/auth/login", response_model=TokenOut)
async def login(body: LoginIn, session: AsyncSession = Depends(get_session)) -> TokenOut:
    user = await session.scalar(select(User).where(User.username == body.username.lower()))
    # verify_password liczy Argon2 także dla nieistniejącego loginu (ten sam czas odpowiedzi).
    password_ok = await verify_password(user.password_hash if user else None, body.password)
    if user is None or not password_ok:
        raise BAD_CREDENTIALS
    return token_for(user)


@router.post("/auth/upgrade", response_model=TokenOut)
async def upgrade_guest(
    body: UpgradeIn,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(get_session),
) -> TokenOut:
    if user.username is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "To konto ma już login i hasło")
    user.username = body.username.lower()
    user.password_hash = await hash_password(body.password)
    user.is_guest = False
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise USERNAME_TAKEN from None
    # Nowy token nie jest potrzebny (to ten sam użytkownik), ale zwracamy ten sam
    # kształt odpowiedzi co login, więc klient obsługuje oba tak samo.
    return token_for(user)


@router.get("/me", response_model=MeOut)
async def me(user: User = Depends(current_user)) -> User:
    return user
