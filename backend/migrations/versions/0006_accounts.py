import sqlalchemy as sa
from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade() -> None:
    op.create_table(
        "users",
        sa.Column("email", sa.String(length=120), nullable=False),
        sa.Column("name", sa.String(length=80), nullable=False),
        sa.Column("role", sa.String(length=16), nullable=False),
        sa.Column("password_hash", sa.String(length=200), nullable=False),
        sa.Column("active", sa.Boolean(), nullable=False),
        sa.PrimaryKeyConstraint("email"),
    )
    op.add_column("cases", sa.Column("assignee", sa.String(length=120), nullable=True))
    op.add_column("events", sa.Column("actor", sa.String(length=80), nullable=False))


def downgrade() -> None:
    op.drop_column("events", "actor")
    op.drop_column("cases", "assignee")
    op.drop_table("users")
