"""more categories

Nowe kategorie: zdrowie i uroda, zwierzęta, elektronika. Lista zakupów to nie tylko
jedzenie, a „Inne” przestaje być workiem na wszystko.

Revision ID: c3d9e1f47a20
Revises: b81f3c2a5d17
Create Date: 2026-12-20 15:00:00
"""
from collections.abc import Sequence

from alembic import op


revision: str = 'c3d9e1f47a20'
down_revision: str | None = 'b81f3c2a5d17'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Na sztywno (zapis historii), jak w migracji a77ebdd6440f.
OLD = (
    "owoce_warzywa", "pieczywo", "nabial", "mieso_ryby", "spizarnia",
    "mrozonki", "napoje", "slodycze", "chemia", "inne",
)
NEW = (*OLD[:-1], "zdrowie", "zwierzeta", "elektronika", "inne")


def _check(categories: tuple[str, ...]) -> str:
    return "category IN (" + ", ".join(f"'{c}'" for c in categories) + ")"


def upgrade() -> None:
    op.drop_constraint('ck_items_category', 'items', type_='check')
    op.create_check_constraint('ck_items_category', 'items', _check(NEW))


def downgrade() -> None:
    # Produkty z nowych kategorii wracają do „inne”, inaczej stary CHECK by ich nie przepuścił.
    op.execute("UPDATE items SET category = 'inne' WHERE category IN ('zdrowie', 'zwierzeta', 'elektronika')")
    op.execute("UPDATE item_history SET category = 'inne' WHERE category IN ('zdrowie', 'zwierzeta', 'elektronika')")
    op.drop_constraint('ck_items_category', 'items', type_='check')
    op.create_check_constraint('ck_items_category', 'items', _check(OLD))
