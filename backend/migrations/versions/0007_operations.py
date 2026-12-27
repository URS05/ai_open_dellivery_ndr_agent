import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"


def upgrade() -> None:
    op.create_table(
        "checkpoints",
        sa.Column("tenant", sa.String(length=64), nullable=False),
        sa.Column("page", sa.Integer(), nullable=False),
        sa.PrimaryKeyConstraint("tenant"),
    )
    op.create_table(
        "tms_calls",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("key", sa.String(length=64), nullable=False),
        sa.Column("at", sa.Double(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_tms_calls_key"), "tms_calls", ["key"], unique=False)
    op.add_column("cases", sa.Column("variant", sa.String(length=1), nullable=True))
    op.add_column("cases", sa.Column("contact", sa.Text(), nullable=True))
    op.add_column("cases", sa.Column("contact_key", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_cases_contact_key"), "cases", ["contact_key"], unique=False)
    op.add_column("messages", sa.Column("sent_at", sa.DateTime(timezone=True), nullable=True))
    op.add_column("messages", sa.Column("external_id", sa.String(length=64), nullable=True))
    op.create_index(op.f("ix_messages_external_id"), "messages", ["external_id"], unique=True)


def downgrade() -> None:
    op.drop_index(op.f("ix_messages_external_id"), table_name="messages")
    op.drop_column("messages", "external_id")
    op.drop_column("messages", "sent_at")
    op.drop_index(op.f("ix_cases_contact_key"), table_name="cases")
    op.drop_column("cases", "contact_key")
    op.drop_column("cases", "contact")
    op.drop_column("cases", "variant")
    op.drop_index(op.f("ix_tms_calls_key"), table_name="tms_calls")
    op.drop_table("tms_calls")
    op.drop_table("checkpoints")
