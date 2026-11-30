"""photos in db

Zdjęcia przenosimy z dysku serwera do bazy. Na hostingu z ulotnym dyskiem (Render free)
pliki znikałyby przy każdym restarcie, a baza (Neon) jest trwała.

Revision ID: 4c1e7a2b9d3f
Revises: 9005e26916db
Create Date: 2026-11-30 16:00:00
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = '4c1e7a2b9d3f'
down_revision: str | None = '9005e26916db'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.create_table(
        'photos',
        sa.Column('key', sa.String(length=40), nullable=False),
        sa.Column('item_id', sa.Uuid(), nullable=False),
        sa.Column('data', sa.LargeBinary(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('key'),
    )
    op.create_index(op.f('ix_photos_item_id'), 'photos', ['item_id'], unique=False)
    # Stare zdjęcia leżały w plikach, których nie przenosimy: produkty tracą zdjęcie
    # zamiast wskazywać na klucz, którego nie ma w tabeli photos.
    op.execute("UPDATE items SET photo = NULL WHERE photo IS NOT NULL")


def downgrade() -> None:
    op.execute("UPDATE items SET photo = NULL WHERE photo IS NOT NULL")
    op.drop_index(op.f('ix_photos_item_id'), table_name='photos')
    op.drop_table('photos')
