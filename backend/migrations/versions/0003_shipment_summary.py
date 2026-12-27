import sqlalchemy as sa
from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.add_column(
        "cases", sa.Column("brand", sa.String(length=64), nullable=False, server_default="")
    )
    op.add_column(
        "cases", sa.Column("cod_amount", sa.Integer(), nullable=False, server_default="0")
    )


def downgrade() -> None:
    op.drop_column("cases", "cod_amount")
    op.drop_column("cases", "brand")
