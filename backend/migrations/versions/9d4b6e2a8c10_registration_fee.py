"""registration fee: customers are approved after the admin confirms payment

Revision ID: 9d4b6e2a8c10
Revises: 7c2e9a1f5b3d
Create Date: 2026-11-28 12:00:00.000000

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import mysql

# revision identifiers, used by Alembic.
revision = '9d4b6e2a8c10'
down_revision = '7c2e9a1f5b3d'
branch_labels = None
depends_on = None


def upgrade():
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.add_column(sa.Column('approved_at', sa.DateTime().with_variant(mysql.DATETIME(fsp=6), 'mysql'), nullable=True))
        batch_op.add_column(sa.Column('fee_amount', sa.Numeric(precision=12, scale=2), nullable=True))
        batch_op.add_column(sa.Column('fee_reference', sa.String(length=120), nullable=True))
        batch_op.add_column(sa.Column('fee_submitted_at', sa.DateTime().with_variant(mysql.DATETIME(fsp=6), 'mysql'), nullable=True))
    # Everyone who already has an account keeps access: only new sign-ups pay the fee.
    op.execute("UPDATE users SET approved_at = created_at")


def downgrade():
    with op.batch_alter_table('users', schema=None) as batch_op:
        batch_op.drop_column('fee_submitted_at')
        batch_op.drop_column('fee_reference')
        batch_op.drop_column('fee_amount')
        batch_op.drop_column('approved_at')
