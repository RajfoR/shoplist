"""item history

Historia produktów listy: źródło podpowiedzi „Często kupujesz” i autouzupełniania.
Startowo wypełniana produktami, które już są na listach.

Revision ID: b81f3c2a5d17
Revises: 4c1e7a2b9d3f
Create Date: 2026-12-20 14:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'b81f3c2a5d17'
down_revision: str | None = '4c1e7a2b9d3f'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'item_history',
        sa.Column('list_id', sa.Uuid(), nullable=False),
        sa.Column('name_key', sa.String(length=120), nullable=False),
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('category', sa.String(length=20), nullable=False),
        sa.Column('quantity', sa.String(length=40), nullable=True),
        sa.Column('uses', sa.Integer(), nullable=False),
        sa.Column('last_used', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['list_id'], ['lists.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('list_id', 'name_key'),
    )
    # Produkty, które już są na listach, od razu trafiają do historii.
    op.execute(
        """
        INSERT INTO item_history (list_id, name_key, name, category, quantity, uses, last_used)
        SELECT DISTINCT ON (list_id, lower(trim(name)))
               list_id, lower(trim(name)), name, category, quantity,
               count(*) OVER (PARTITION BY list_id, lower(trim(name))),
               max(created_at) OVER (PARTITION BY list_id, lower(trim(name)))
        FROM items
        ORDER BY list_id, lower(trim(name)), created_at DESC
        """
    )


def downgrade() -> None:
    op.drop_table('item_history')
