"""item trash

Miękkie usuwanie produktów: `deleted_at` zamiast DELETE, żeby „Cofnij” działało u
wszystkich, a produkt znikał od razu.

Revision ID: d4f0a8b2c611
Revises: c3d9e1f47a20
Create Date: 2026-12-20 16:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'd4f0a8b2c611'
down_revision: str | None = 'c3d9e1f47a20'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column('items', sa.Column('deleted_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    # Produkty z kosza znikają naprawdę: stary schemat nie umiałby ich ukryć.
    op.execute("DELETE FROM items WHERE deleted_at IS NOT NULL")
    op.drop_column('items', 'deleted_at')
