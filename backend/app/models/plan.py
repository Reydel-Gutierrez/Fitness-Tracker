from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, Index, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base
from app.lib.time import utcnow

# The kind of WorkoutTemplate that belongs to one planned workout. It is not in the workout library.
PLAN_TEMPLATE = "plan"


class PlannedWorkout(Base):
    """A workout planned for one date, on top of the weekly program.

    When it stands in for a day of the program, `replaces_*` say which one. The program's template and
    the date identify that day, because the rows of a program are recreated whenever it is edited.
    A row without a template only takes that day off.
    """

    __tablename__ = "planned_workouts"
    __table_args__ = (
        Index("ix_planned_user_date", "user_id", "date"),
        Index("ix_planned_user_replaces", "user_id", "replaces_date"),
        # An assistant can hold on to an id, so a removed plan's id is never used again.
        {"sqlite_autoincrement": True},
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    date: Mapped[date] = mapped_column(Date)
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("workout_templates.id", ondelete="CASCADE"), nullable=True, index=True
    )
    location: Mapped[str | None] = mapped_column(String(32), nullable=True)
    replaces_template_id: Mapped[int | None] = mapped_column(Integer, nullable=True)
    replaces_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, server_default=func.now())

    template = relationship("WorkoutTemplate")
