"""Connector keys.

Revision ID: 002_connector_keys
Revises: 001_initial
Create Date: 2026-12-31
"""

from alembic import op

revision = "002_connector_keys"
down_revision = "001_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    from app.models.connector import ConnectorKey

    # The app also creates missing tables on startup, so the table may exist already.
    ConnectorKey.__table__.create(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    from app.models.connector import ConnectorKey

    ConnectorKey.__table__.drop(bind=op.get_bind(), checkfirst=True)
