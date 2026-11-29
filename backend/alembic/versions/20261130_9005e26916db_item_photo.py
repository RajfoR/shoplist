"""item photo

Revision ID: 9005e26916db
Revises: cb9a84f5c794
Create Date: 2026-11-30 00:42:21.622499
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = '9005e26916db'
down_revision: str | None = 'cb9a84f5c794'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Kolumna z kluczem pliku zdjęcia. NULL = produkt bez zdjęcia (wszystkie istniejące).
    op.add_column('items', sa.Column('photo', sa.String(length=40), nullable=True))


def downgrade() -> None:
    # Uwaga: pliki zdjęć na dysku zostają, usuwamy tylko informację w bazie.
    op.drop_column('items', 'photo')
