"""inquiry kinds: construction, land, rent

Revision ID: 7c2e9a1f5b3d
Revises: 4301f1dbbc08
Create Date: 2026-11-28 10:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

# revision identifiers, used by Alembic.
revision = '7c2e9a1f5b3d'
down_revision = '4301f1dbbc08'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('inquiries', schema=None) as batch_op:
        # server_default backfills every existing row as a construction inquiry.
        batch_op.add_column(sa.Column('kind', sa.String(length=20), server_default='construction', nullable=False))
        batch_op.add_column(sa.Column('land_use', sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column('property_type', sa.String(length=20), nullable=True))
        batch_op.add_column(sa.Column('bedrooms', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('bathrooms', sa.Integer(), nullable=True))
        batch_op.add_column(sa.Column('furnishing', sa.String(length=20), nullable=True))
        batch_op.alter_column('project_type',
               existing_type=mysql.VARCHAR(length=20),
               nullable=True)
        batch_op.create_index(batch_op.f('ix_inquiries_kind'), ['kind'], unique=False)


def downgrade():
    # Land and rent requests cannot exist in the old schema (project_type was NOT NULL).
    # Deleting them cascades to their activities, messages, notes and assignments.
    op.execute("DELETE FROM inquiries WHERE kind <> 'construction' OR project_type IS NULL")
    with op.batch_alter_table('inquiries', schema=None) as batch_op:
        batch_op.drop_index(batch_op.f('ix_inquiries_kind'))
        batch_op.alter_column('project_type',
               existing_type=mysql.VARCHAR(length=20),
               nullable=False)
        batch_op.drop_column('furnishing')
        batch_op.drop_column('bathrooms')
        batch_op.drop_column('bedrooms')
        batch_op.drop_column('property_type')
        batch_op.drop_column('land_use')
        batch_op.drop_column('kind')
