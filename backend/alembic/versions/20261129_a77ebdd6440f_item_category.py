"""item category

Revision ID: a77ebdd6440f
Revises: 607dd00fa8fe
Create Date: 2026-11-29 21:28:54.131283
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'a77ebdd6440f'
down_revision: str | None = '607dd00fa8fe'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Lista wpisana na sztywno, a nie importowana z app.categories: migracja to zapis
# historii. Gdy kiedyś zmienimy kategorie, ta migracja ma dalej robić dokładnie to samo.
CATEGORIES = (
    "owoce_warzywa", "pieczywo", "nabial", "mieso_ryby", "spizarnia",
    "mrozonki", "napoje", "slodycze", "chemia", "inne",
)


def upgrade() -> None:
    # server_default: istniejące produkty dostają od razu „inne”, więc NOT NULL
    # można dodać bez osobnego UPDATE.
    op.add_column(
        'items',
        sa.Column('category', sa.String(length=20), server_default='inne', nullable=False),
    )
    # Alembic nie wykrywa CHECK-ów sam (autogenerate), więc dopisane ręcznie.
    allowed = ", ".join(f"'{c}'" for c in CATEGORIES)
    op.create_check_constraint('ck_items_category', 'items', f"category IN ({allowed})")


def downgrade() -> None:
    op.drop_constraint('ck_items_category', 'items', type_='check')
    op.drop_column('items', 'category')
