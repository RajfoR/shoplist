import uuid
from datetime import UTC, datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, LargeBinary, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.categories import CATEGORIES, DEFAULT_CATEGORY
from app.db import Base


def utcnow() -> datetime:
    return datetime.now(UTC)


# Znaczniki czasu liczone po stronie Pythona: po commicie wartość jest od razu
# w obiekcie, bez dodatkowego SELECT-a (który w async SQLAlchemy kończy się
# MissingGreenlet przy lazy loadzie).
def created_col() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), default=utcnow)


def updated_col() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class User(Base):
    __tablename__ = "users"
    # Nazwany jawnie, żeby migracja i create_all (testy) dawały identyczną bazę.
    __table_args__ = (UniqueConstraint("username", name="uq_users_username"),)

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    display_name: Mapped[str] = mapped_column(String(40))
    is_guest: Mapped[bool] = mapped_column(default=True)
    # Konto z hasłem: login (zawsze małymi literami, unikalny) i hash Argon2.
    # U gości oba pola są puste.
    username: Mapped[str | None] = mapped_column(String(32))
    password_hash: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = created_col()


class ShoppingList(Base):
    __tablename__ = "lists"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(80))
    owner_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    share_token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = created_col()
    updated_at: Mapped[datetime] = updated_col()


class ListMember(Base):
    __tablename__ = "list_members"

    list_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lists.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True
    )
    joined_at: Mapped[datetime] = created_col()


class Item(Base):
    __tablename__ = "items"
    # Druga linia obrony obok walidacji Pydantic: baza sama odrzuci nieznaną kategorię,
    # nawet gdyby ktoś wpisał ją z pominięciem API (skrypt, ręczny SQL).
    __table_args__ = (
        CheckConstraint(
            "category IN (" + ", ".join(f"'{c}'" for c in CATEGORIES) + ")",
            name="ck_items_category",
        ),
    )

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    list_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lists.id", ondelete="CASCADE"), index=True
    )
    name: Mapped[str] = mapped_column(String(120))
    quantity: Mapped[str | None] = mapped_column(String(40))
    category: Mapped[str] = mapped_column(
        String(20), default=DEFAULT_CATEGORY, server_default=DEFAULT_CATEGORY
    )
    # Klucz zdjęcia z tabeli photos, np. "3f2a…c9.jpg". Bez zdjęcia: NULL.
    photo: Mapped[str | None] = mapped_column(String(40))
    checked: Mapped[bool] = mapped_column(default=False)
    version: Mapped[int] = mapped_column(default=1)
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = created_col()
    updated_at: Mapped[datetime] = updated_col()
    # Kosz: usunięty produkt znika u wszystkich od razu, ale przez chwilę da się go przywrócić
    # („Cofnij”). NULL = produkt na liście.
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class Photo(Base):
    """Przetworzone zdjęcie produktu (JPEG ~100–200 KB) trzymane w bazie.

    W bazie, a nie na dysku serwera: na hostingu typu Render dysk kontenera jest ulotny
    (znika przy restarcie), a baza (Neon) jest trwała. Przy okazji zapis zdjęcia i zmiana
    produktu dzieją się w jednej transakcji.
    """

    __tablename__ = "photos"

    key: Mapped[str] = mapped_column(String(40), primary_key=True)
    # CASCADE: usunięcie produktu (także „Wyczyść kupione” i usunięcie listy) usuwa
    # jego zdjęcia w bazie. Nie trzeba pamiętać o sprzątaniu w każdym endpoincie.
    item_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("items.id", ondelete="CASCADE"), index=True
    )
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = created_col()


class ItemHistory(Base):
    """Co ta lista już kiedyś kupowała: źródło podpowiedzi „Często kupujesz”.

    Jeden wiersz na nazwę produktu w liście. Dodanie produktu zwiększa `uses`,
    a usunięcie czy „Wyczyść kupione” historii nie rusza (o to chodzi: pamiętamy
    produkty, których na liście już nie ma).
    """

    __tablename__ = "item_history"

    list_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("lists.id", ondelete="CASCADE"), primary_key=True
    )
    # Klucz porównania: małe litery, bez spacji na brzegach („Mleko ” = „mleko”).
    name_key: Mapped[str] = mapped_column(String(120), primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(20))
    quantity: Mapped[str | None] = mapped_column(String(40))
    uses: Mapped[int] = mapped_column(default=1)
    last_used: Mapped[datetime] = created_col()
