"""create schedule_blocks table

Revision ID: e5a7c9d2f4b6
Revises: d4e8b2f6a1c3
Create Date: 2026-12-18 19:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "e5a7c9d2f4b6"
down_revision: str | Sequence[str] | None = "d4e8b2f6a1c3"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Create weekly timetable schedule blocks."""
    op.create_table(
        "schedule_blocks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("title", sa.String(length=200), nullable=False),
        sa.Column(
            "block_type",
            sa.Enum(
                "deep",
                "learning",
                "routine",
                "project",
                name="schedule_block_type",
                native_enum=False,
                create_constraint=True,
                length=20,
            ),
            nullable=False,
        ),
        sa.Column("weekday", sa.Integer(), nullable=False),
        sa.Column("start_time", sa.Time(), nullable=False),
        sa.Column("duration_minutes", sa.Integer(), nullable=False),
        sa.Column("task_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.CheckConstraint(
            "weekday >= 0 AND weekday <= 6",
            name=op.f("ck_schedule_blocks_weekday_range"),
        ),
        sa.CheckConstraint(
            "duration_minutes > 0",
            name=op.f("ck_schedule_blocks_duration_positive"),
        ),
        sa.ForeignKeyConstraint(
            ["task_id"],
            ["tasks.id"],
            name=op.f("fk_schedule_blocks_task_id_tasks"),
            ondelete="SET NULL",
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_schedule_blocks")),
    )
    op.create_index(
        op.f("ix_schedule_blocks_weekday_start_time"),
        "schedule_blocks",
        ["weekday", "start_time"],
        unique=False,
    )
    op.create_index(
        op.f("ix_schedule_blocks_task_id"),
        "schedule_blocks",
        ["task_id"],
        unique=False,
    )


def downgrade() -> None:
    """Drop schedule blocks and their indexes."""
    op.drop_index(op.f("ix_schedule_blocks_task_id"), table_name="schedule_blocks")
    op.drop_index(op.f("ix_schedule_blocks_weekday_start_time"), table_name="schedule_blocks")
    op.drop_table("schedule_blocks")
