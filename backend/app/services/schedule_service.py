"""What is planned for each date: the weekly program, plus workouts planned, moved or cancelled for one date."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date, timedelta

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.lib.time import profile_today
from app.models.plan import PLAN_TEMPLATE, PlannedWorkout
from app.models.program import Program, ProgramWorkout
from app.models.session import WorkoutSession
from app.models.user import User
from app.schemas.training import PrescribedSetIn, TemplateExerciseIn, WorkoutTemplateIn
from app.services.units_service import get_or_create_profile
from app.services.workout_service import add_template, change_template, get_template


@dataclass
class Planned:
    """One planned workout. The id is `plan-<row>` or, for a day of the program, `program-<template>-<date>`."""

    id: str
    date: date
    template_id: int
    name: str
    location: str | None = None
    program_id: int | None = None


def _day_id(template_id: int, day: date) -> str:
    return f"program-{template_id}-{day.isoformat()}"


def planned_between(db: Session, user: User, start: date, end: date) -> list[Planned]:
    rows = db.scalars(
        select(PlannedWorkout)
        .options(selectinload(PlannedWorkout.template))
        .where(
            PlannedWorkout.user_id == user.id,
            or_(PlannedWorkout.date.between(start, end), PlannedWorkout.replaces_date.between(start, end)),
        )
        .order_by(PlannedWorkout.id)
    ).all()
    replaced = {(row.replaces_template_id, row.replaces_date) for row in rows}
    found = [
        Planned(f"plan-{row.id}", row.date, row.template_id, row.template.name, row.location)
        for row in rows
        if row.template and start <= row.date <= end
    ]
    program = db.scalars(
        select(Program)
        .options(selectinload(Program.workouts).selectinload(ProgramWorkout.template))
        .where(Program.user_id == user.id, Program.is_active.is_(True))
    ).first()
    for offset in range((end - start).days + 1 if program else 0):
        day = start + timedelta(days=offset)
        for item in program.workouts:
            if item.weekday == day.weekday() and (item.template_id, day) not in replaced:
                name = (item.template.name if item.template else None) or item.name_override or "Workout"
                found.append(Planned(_day_id(item.template_id, day), day, item.template_id, name, None, program.id))
    return sorted(found, key=lambda p: p.date)


def session_for(planned: Planned, sessions: Iterable[WorkoutSession]) -> WorkoutSession | None:
    """The session that was done for this plan. A finished one wins over one that was started again."""
    order = ("completed", "in_progress", "abandoned")
    matches = [s for s in sessions if s.scheduled_date == planned.date and s.template_id == planned.template_id]
    return min(matches, key=lambda s: order.index(s.status), default=None)


def _sessions(db: Session, user: User, start: date, end: date) -> list[WorkoutSession]:
    return list(
        db.scalars(
            select(WorkoutSession).where(
                WorkoutSession.user_id == user.id, WorkoutSession.scheduled_date.between(start, end)
            )
        ).all()
    )


def calendar_items(db: Session, user: User, start: date, end: date) -> list[dict]:
    """Planned workouts with their status, and every other session in the period."""
    today = profile_today(get_or_create_profile(db, user))
    sessions = _sessions(db, user, start, end)
    items = []
    used = set()
    for planned in planned_between(db, user, start, end):
        session = session_for(planned, sessions)
        if session:
            used.add(session.id)
        items.append(
            {
                "id": planned.id,
                "date": planned.date.isoformat(),
                "name": planned.name,
                "status": session.status if session else "missed" if planned.date < today else "scheduled",
                "session_id": session.id if session else None,
                "template_id": planned.template_id,
                "location": planned.location,
                "kind": session.status if session else "scheduled",
            }
        )
    for s in sessions:
        if s.id not in used:
            items.append(
                {
                    "id": None,
                    "date": s.scheduled_date.isoformat(),
                    "name": s.name,
                    "status": s.status,
                    "session_id": s.id,
                    "template_id": s.template_id,
                    "location": None,
                    "kind": "unscheduled" if s.source in {"quick", "extra"} else s.status,
                }
            )
    return items


def workout_for(db: Session, user: User, day: date) -> dict | None:
    """The planned workout to show for a day, with its exercises: the first one that is not done yet."""
    planned = planned_between(db, user, day, day)
    if not planned:
        return None
    sessions = _sessions(db, user, day, day)

    def is_done(item: Planned) -> bool:
        session = session_for(item, sessions)
        return bool(session and session.status == "completed")

    item = next((p for p in planned if not is_done(p)), planned[0])
    return {
        "id": item.id,
        "template_id": item.template_id,
        "program_id": item.program_id,
        "name_override": None,
        "location": item.location,
        "template": get_template(db, user, item.template_id),
    }


def find_planned(db: Session, user: User, planned_id: str) -> Planned:
    kind, _, rest = planned_id.strip().partition("-")
    day = None
    try:
        if kind == "plan":
            row = db.get(PlannedWorkout, int(rest))
            day = row.date if row and row.user_id == user.id else None
        elif kind == "program":
            day = date.fromisoformat(rest.partition("-")[2])
    except (ValueError, OverflowError):
        pass
    found = next((p for p in planned_between(db, user, day, day) if p.id == planned_id.strip()), None) if day else None
    if not found:
        raise HTTPException(404, f"No planned workout has the id '{planned_id}'. It may have been moved or cancelled")
    return found


def planned_session(db: Session, user: User, planned: Planned) -> WorkoutSession | None:
    return session_for(planned, _sessions(db, user, planned.date, planned.date))


def _require_open(db: Session, user: User, planned: Planned) -> None:
    session = planned_session(db, user, planned)
    if session and session.status != "abandoned":
        state = "already completed" if session.status == "completed" else "in progress"
        raise HTTPException(400, f"{planned.name} on {planned.date} is {state} (workout {session.id}), so its plan can't change")


def open_on(db: Session, user: User, day: date) -> list[Planned]:
    """What is still to do that day."""
    sessions = _sessions(db, user, day, day)
    taken = []
    for planned in planned_between(db, user, day, day):
        session = session_for(planned, sessions)
        if not session or session.status == "abandoned":
            taken.append(planned)
    return taken


def _remove(db: Session, user: User, planned: Planned) -> None:
    """Take a workout off its date without committing."""
    if planned.program_id:
        db.add(
            PlannedWorkout(
                user_id=user.id, date=planned.date, replaces_template_id=planned.template_id, replaces_date=planned.date
            )
        )
        return
    row = db.get(PlannedWorkout, int(planned.id.removeprefix("plan-")))
    template = row.template
    db.query(WorkoutSession).filter(WorkoutSession.template_id == template.id).update(
        {"template_id": None}, synchronize_session=False
    )
    if row.replaces_date:
        # The day of the program it stood in for stays off.
        row.template = None
        row.date = row.replaces_date
    else:
        db.delete(row)
    db.flush()
    db.delete(template)


def _own_row(db: Session, user: User, planned: Planned) -> PlannedWorkout:
    """The row behind a plan. A day of the program first gets its own copy, so the program does not change."""
    if not planned.program_id:
        return db.get(PlannedWorkout, int(planned.id.removeprefix("plan-")))
    template = add_template(db, user, copy_of(get_template(db, user, planned.template_id)), PLAN_TEMPLATE)
    row = PlannedWorkout(
        user_id=user.id,
        date=planned.date,
        template_id=template.id,
        replaces_template_id=planned.template_id,
        replaces_date=planned.date,
    )
    db.add(row)
    db.flush()
    return row


def copy_of(template: dict) -> WorkoutTemplateIn:
    return WorkoutTemplateIn(
        name=template["name"],
        notes=template["notes"],
        estimated_duration_minutes=template["estimated_duration_minutes"],
        exercises=[
            TemplateExerciseIn(
                exercise_id=ex["exercise_id"],
                notes=ex["notes"],
                rest_seconds=ex["rest_seconds"],
                sets=[PrescribedSetIn(**{k: s.get(k) for k in PrescribedSetIn.model_fields}) for s in ex["sets"]],
            )
            for ex in template["exercises"]
        ],
    )


def _clear_day(db: Session, user: User, day: date, if_taken: str, moving: str | None = None) -> None:
    today = profile_today(get_or_create_profile(db, user))
    if day < today:
        raise HTTPException(400, f"{day} is in the past. Today is {today} for the user")
    others = [p for p in open_on(db, user, day) if p.id != moving]
    if others and if_taken == "stop":
        names = ", ".join(f"{p.name} ({p.id})" for p in others)
        raise HTTPException(409, f"Nothing was changed: {day} already has {names}. Ask the user whether to replace it or do both")
    if if_taken == "replace":
        for planned in others:
            _remove(db, user, planned)


def plan_workout(
    db: Session, user: User, day: date, workout: WorkoutTemplateIn, location: str | None = None, if_taken: str = "stop"
) -> Planned:
    _clear_day(db, user, day, if_taken)
    template = add_template(db, user, workout, PLAN_TEMPLATE)
    row = PlannedWorkout(user_id=user.id, date=day, template_id=template.id, location=location)
    db.add(row)
    db.commit()
    return find_planned(db, user, f"plan-{row.id}")


def change_planned(
    db: Session, user: User, planned_id: str, change: dict, location: str | None = None
) -> Planned:
    """Change this one workout. `change` holds only the fields of WorkoutTemplateIn to replace."""
    planned = find_planned(db, user, planned_id)
    _require_open(db, user, planned)
    row = _own_row(db, user, planned)
    current = copy_of(get_template(db, user, row.template_id))
    if "exercises" not in change:
        current.exercises = None
    change_template(db, user, row.template_id, current.model_copy(update=change))
    if location is not None:
        row.location = location or None
    db.commit()
    return find_planned(db, user, f"plan-{row.id}")


def move_planned(db: Session, user: User, planned_id: str, day: date, if_taken: str = "stop") -> Planned:
    planned = find_planned(db, user, planned_id)
    _require_open(db, user, planned)
    if day == planned.date:
        return planned
    _clear_day(db, user, day, if_taken, moving=planned.id)
    row = _own_row(db, user, planned)
    row.date = day
    db.commit()
    return find_planned(db, user, f"plan-{row.id}")


def follow_session(db: Session, user: User, planned: Planned, session: WorkoutSession, day: date) -> None:
    """A planned workout was done on another day, so its plan moves there. Does not commit."""
    row = _own_row(db, user, planned)
    row.date = day
    session.template_id = row.template_id


def cancel_planned(db: Session, user: User, planned_id: str) -> None:
    planned = find_planned(db, user, planned_id)
    _require_open(db, user, planned)
    _remove(db, user, planned)
    db.commit()
