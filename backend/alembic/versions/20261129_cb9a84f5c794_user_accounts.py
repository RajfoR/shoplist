"""user accounts

Revision ID: cb9a84f5c794
Revises: a77ebdd6440f
Create Date: 2026-11-29 22:27:04.203791
"""
from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op


revision: str = 'cb9a84f5c794'
down_revision: str | None = 'a77ebdd6440f'
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    # Obie kolumny dopuszczają NULL: istniejący goście nie mają loginu ani hasła.
    op.add_column('users', sa.Column('username', sa.String(length=32), nullable=True))
    op.add_column('users', sa.Column('password_hash', sa.String(length=255), nullable=True))
    # UNIQUE w PostgreSQL pozwala na wiele NULL-i, więc goście się nie gryzą.
    op.create_unique_constraint('uq_users_username', 'users', ['username'])


def downgrade() -> None:
    op.drop_constraint('uq_users_username', 'users', type_='unique')
    op.drop_column('users', 'password_hash')
    op.drop_column('users', 'username')
