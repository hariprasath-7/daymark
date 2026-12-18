"""add project_id to tasks

Revision ID: d4e8b2f6a1c3
Revises: a1c4e7f29b30
Create Date: 2026-12-18 11:00:00.000000

"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

# revision identifiers, used by Alembic.
revision: str = "d4e8b2f6a1c3"
down_revision: str | Sequence[str] | None = "a1c4e7f29b30"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    """Link tasks to projects with an optional SET NULL foreign key."""
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.add_column(sa.Column("project_id", sa.Uuid(), nullable=True))
        batch_op.create_foreign_key(
            op.f("fk_tasks_project_id_projects"),
            "projects",
            ["project_id"],
            ["id"],
            ondelete="SET NULL",
        )
        batch_op.create_index(op.f("ix_tasks_project_id"), ["project_id"], unique=False)


def downgrade() -> None:
    """Remove the task-project link without touching tasks or projects data."""
    with op.batch_alter_table("tasks") as batch_op:
        batch_op.drop_index(op.f("ix_tasks_project_id"))
        batch_op.drop_constraint(op.f("fk_tasks_project_id_projects"), type_="foreignkey")
        batch_op.drop_column("project_id")
