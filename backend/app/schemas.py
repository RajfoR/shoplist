import uuid
from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from app.categories import DEFAULT_CATEGORY, Category


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class UserOut(ORM):
    id: uuid.UUID
    display_name: str
    is_guest: bool


class MeOut(UserOut):
    """Dane zalogowanego użytkownika. Login widzi tylko on sam: w `UserOut`
    (członkowie listy, osoby online) go nie ma, żeby nie ułatwiać zgadywania haseł."""

    username: str | None


class GuestIn(BaseModel):
    display_name: str = Field(min_length=1, max_length=40)


# Zaczyna się i kończy literą lub cyfrą, w środku może mieć też . _ -
# (np. "jan.kowalski", "anna_23"). Wielkość liter bez znaczenia (zapis małymi).
Username = Annotated[
    str,
    Field(min_length=3, max_length=32, pattern=r"^[A-Za-z0-9](?:[A-Za-z0-9_.-]*[A-Za-z0-9])?$"),
]
# Minimum 8 znaków (NIST SP 800-63B). Górny limit chroni serwer przed liczeniem
# Argon2 dla megabajtowych „haseł”.
Password = Annotated[str, Field(min_length=8, max_length=128)]


class RegisterIn(BaseModel):
    username: Username
    password: Password
    display_name: str = Field(min_length=1, max_length=40)


class LoginIn(BaseModel):
    # Bez wzorca i minimów: przy logowaniu każdy błąd ma wyglądać tak samo (401).
    username: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=128)


class UpgradeIn(BaseModel):
    """Gość zakłada konto: dostaje login i hasło, zachowuje listy."""

    username: Username
    password: Password


class TokenOut(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"  # noqa: S105
    user: MeOut


class ItemOut(ORM):
    id: uuid.UUID
    list_id: uuid.UUID
    name: str
    quantity: str | None
    category: Category
    # Klucz zdjęcia; adres to {API}/photos/{photo}. null = brak zdjęcia.
    photo: str | None
    checked: bool
    version: int
    created_by: uuid.UUID | None
    created_at: datetime
    updated_at: datetime


class ItemCreate(BaseModel):
    # Opcjonalne id generowane przez klienta: optimistic update i event z WS
    # dotyczą wtedy tego samego obiektu, więc nie ma duplikatów ani podmiany id.
    id: uuid.UUID | None = None
    name: str = Field(min_length=1, max_length=120)
    quantity: str | None = Field(default=None, max_length=40)
    category: Category = DEFAULT_CATEGORY


class ItemUpdate(BaseModel):
    """Pola pominięte = bez zmian. `quantity: null` = wyczyść ilość."""

    name: str | None = Field(default=None, min_length=1, max_length=120)
    quantity: str | None = Field(default=None, max_length=40)
    category: Category | None = None
    checked: bool | None = None


class ListOut(ORM):
    id: uuid.UUID
    name: str
    owner_id: uuid.UUID
    created_at: datetime
    updated_at: datetime


class ListSummary(ListOut):
    """Lista na ekranie „Twoje listy”: z licznikami, żeby było widać postęp bez wchodzenia."""

    item_count: int
    checked_count: int
    member_count: int


class SuggestionOut(ORM):
    """Produkt z historii listy: podpowiedź przy dodawaniu."""

    # Klucz wpisu (małe litery): klient dopasowuje po nim także odmienione formy.
    name_key: str
    name: str
    category: Category
    quantity: str | None
    uses: int


class ShareTokenOut(BaseModel):
    share_token: str


class ListDetail(ListOut):
    share_token: str
    items: list[ItemOut]
    members: list[UserOut]


class ListCreate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class ListUpdate(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class JoinIn(BaseModel):
    share_token: str = Field(min_length=1, max_length=64)


class ClearedOut(BaseModel):
    """Wynik „Wyczyść kupione”: id usuniętych produktów."""

    deleted: list[uuid.UUID]
