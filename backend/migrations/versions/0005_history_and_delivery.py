import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    op.create_table(
        "events",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("case_id", sa.String(length=32), nullable=False),
        sa.Column("kind", sa.String(length=32), nullable=False),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(
            ["case_id"],
            ["cases.id"],
        ),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_events_case_id"), "events", ["case_id"], unique=False)
    op.add_column("cases", sa.Column("attempted_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("cases", sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column(
        "cases", sa.Column("model_reads", sa.Integer(), nullable=False, server_default="0")
    )


def downgrade() -> None:
    op.drop_column("cases", "model_reads")
    op.drop_column("cases", "delivered_at")
    op.drop_column("cases", "attempted_at")
    op.drop_index(op.f("ix_events_case_id"), table_name="events")
    op.drop_table("events")
