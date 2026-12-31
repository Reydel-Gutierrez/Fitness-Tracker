"""Planning tools: dated workouts, the weekly program and the workout library."""

from datetime import date, timedelta
from typing import Annotated, Any, Literal

from mcp.server.fastmcp import Context
from mcp.server.fastmcp.exceptions import ToolError
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.connector.tools import (
    ADD,
    CHANGE,
    READ,
    Day,
    ExerciseInput,
    ExerciseRef,
    Minutes,
    Notes,
    find_exercise,
    log_day,
    performed,
    run,
    server,
    session_summary,
)
from app.models.user import User
from app.schemas.training import PrescribedSetIn, ProgramIn, ProgramWorkoutIn, TemplateExerciseIn, WorkoutTemplateIn
from app.services.connector_service import user_today, user_zone
from app.services.exercise_service import CARDIO_TYPES, get_exercise
from app.services.program_service import active_program, create_program, update_program
from app.services.schedule_service import (
    Planned,
    calendar_items,
    cancel_planned,
    change_planned,
    copy_of,
    find_planned,
    move_planned,
    plan_workout,
)
from app.services.session_service import CompletedExercise, CompletedSet, log_completed_session
from app.services.units_service import get_or_create_profile, to_kg
from app.services.workout_service import create_template, delete_template as remove_template
from app.services.workout_service import get_template as load_template
from app.services.workout_service import list_templates as load_templates
from app.services.workout_service import update_template as save_template

WEEKDAYS = ("monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday")

PlannedId = Annotated[str, Field(min_length=1, max_length=64, description="The id from list_schedule")]
Name = Annotated[str, Field(min_length=1, max_length=200, pattern=r"\S")]
Location = Literal["home", "gym", "outdoors"]
IfTaken = Annotated[
    Literal["stop", "replace", "add"],
    Field(
        description="When that date already has an unfinished workout: stop and say so, replace it, or add this as a "
        "second one. Ask the user before you use replace or add."
    ),
]
PlannedMinutes = Annotated[int | None, Field(ge=1, le=600, description="Expected length")]


class PlannedSet(BaseModel):
    reps: int = Field(ge=1, le=1000, description="Target. For a range, the low end.")
    max_reps: int | None = Field(default=None, ge=1, le=1000, description="The high end of a range")
    weight: float | None = Field(
        default=None, ge=0, le=5000, description="Target in the user's weight unit. For bodyweight, the added weight."
    )
    rpe: float | None = Field(default=None, ge=1, le=10, description="Target effort")
    rest_seconds: int | None = Field(default=None, ge=0, le=3600, description="Leave out to use the exercise's rest")
    set_type: Literal["warmup", "working", "drop", "failure", "backoff"] = "working"
    count: int = Field(default=1, ge=1, le=20, description="How many sets like this one in a row")


class PlannedExercise(BaseModel):
    exercise: ExerciseRef
    sets: list[PlannedSet] = Field(default_factory=list, max_length=30, description="For strength and bodyweight")
    duration_minutes: float | None = Field(default=None, gt=0, le=600, description="Target for cardio and timed")
    distance_m: float | None = Field(default=None, gt=0, le=1_000_000, description="Target in meters, for cardio")
    rest_seconds: int = Field(default=90, ge=0, le=3600, description="Rest between sets")
    notes: str | None = Field(
        default=None, max_length=500, description="Shown during the workout. Write supersets here: 'Superset with Dips'."
    )


Exercises = Annotated[list[PlannedExercise], Field(min_length=1, max_length=40, description="In workout order")]


def _prescribed(db: Session, user: User, items: list[PlannedExercise]) -> list[TemplateExerciseIn]:
    out = []
    for item in items:
        exercise = find_exercise(db, user, item.exercise)
        if exercise.exercise_type in CARDIO_TYPES:
            if item.sets or not (item.duration_minutes or item.distance_m):
                raise ToolError(f"Nothing was saved: {exercise.name} needs duration_minutes or distance_m, not sets.")
            sets = [
                PrescribedSetIn(
                    target_duration_seconds=round(item.duration_minutes * 60) if item.duration_minutes else None,
                    target_distance_m=item.distance_m,
                )
            ]
        else:
            if not item.sets:
                raise ToolError(f"Nothing was saved: {exercise.name} needs at least one set.")
            sets = []
            for s in item.sets:
                if s.max_reps and s.max_reps < s.reps:
                    raise ToolError(f"Nothing was saved: {exercise.name} has max_reps below reps.")
                sets += [
                    PrescribedSetIn(
                        set_type=s.set_type,
                        target_reps=s.reps,
                        min_reps=s.reps if s.max_reps else None,
                        max_reps=s.max_reps,
                        target_rpe=s.rpe,
                        target_weight=s.weight,
                        rest_seconds=s.rest_seconds,
                    )
                ] * s.count
        out.append(TemplateExerciseIn(exercise_id=exercise.id, notes=item.notes, rest_seconds=item.rest_seconds, sets=sets))
    return out


def _prescription(template: dict) -> dict:
    exercises = []
    for order, ex in enumerate(template["exercises"], start=1):
        kind = ex["exercise"]["exercise_type"] if ex["exercise"] else "strength"
        item: dict[str, Any] = {
            "order": order,
            "exercise_id": ex["exercise_id"],
            "exercise": ex["exercise"]["name"] if ex["exercise"] else None,
            "type": kind,
            "notes": ex["notes"],
        }
        if kind in CARDIO_TYPES:
            first = ex["sets"][0] if ex["sets"] else {}
            seconds = first.get("target_duration_seconds")
            item["duration_minutes"] = round(seconds / 60, 1) if seconds else None
            item["distance_m"] = first.get("target_distance_m")
        else:
            item["rest_seconds"] = ex["rest_seconds"]
            names = {
                "set_type": "set_type", "target_reps": "reps", "max_reps": "max_reps", "target_weight": "weight",
                "target_rpe": "rpe", "target_effort": "effort", "rest_seconds": "rest_seconds",
            }
            item["sets"] = [{new: s[old] for old, new in names.items() if s[old] is not None} for s in ex["sets"]]
        exercises.append(item)
    return {
        "name": template["name"],
        "notes": template["notes"],
        "estimated_duration_minutes": template["estimated_duration_minutes"],
        "exercises": exercises,
    }


def _planned(db: Session, user: User, planned: Planned) -> dict:
    status = next(i for i in calendar_items(db, user, planned.date, planned.date) if i["id"] == planned.id)
    return {
        "id": planned.id,
        "date": planned.date,
        "weekday": WEEKDAYS[planned.date.weekday()],
        "status": status["status"],
        "workout_id": status["session_id"],
        "location": planned.location,
        "from_weekly_program": planned.program_id is not None,
        **_prescription(load_template(db, user, planned.template_id)),
    }


# Dated workouts


@server.tool(annotations=READ)
async def list_schedule(ctx: Context, start: Day = None, end: Day = None) -> list[dict]:
    """Planned and done workouts in a period, by default from today through the next 6 days. At most 92 days.

    Status is scheduled, missed, in_progress, completed or abandoned. `id` is the planned workout, for the
    *_scheduled_workout tools. `workout_id` is the logged session, for get_workout. Days not listed are rest days.
    """

    def work(db: Session, user: User) -> list[dict]:
        first = start or user_today(db, user)
        last = end or first + timedelta(days=6)
        if not 0 <= (last - first).days < 92:
            raise ToolError("Give an end on or after the start, at most 92 days in total.")
        keys = ("id", "date", "name", "status", "location")
        items = sorted(calendar_items(db, user, first, last), key=lambda i: i["date"])
        return [
            {
                **{k: i[k] for k in keys},
                "weekday": WEEKDAYS[date.fromisoformat(i["date"]).weekday()],
                "workout_id": i["session_id"],
            }
            for i in items
        ]

    return await run(ctx, work)


@server.tool(annotations=READ)
async def get_scheduled_workout(
    ctx: Context, scheduled_id: PlannedId | None = None, day: Day = None
) -> list[dict]:
    """What to do in a planned workout: exercises in order with target sets, reps, weight, RPE, rest and notes.

    Give an id, or a day to get everything planned for it. An empty list means a rest day.
    """

    def work(db: Session, user: User) -> list[dict]:
        if scheduled_id:
            return [_planned(db, user, find_planned(db, user, scheduled_id))]
        when = day or user_today(db, user)
        ids = [i["id"] for i in calendar_items(db, user, when, when) if i["id"]]
        return [_planned(db, user, find_planned(db, user, i)) for i in ids]

    return await run(ctx, work)


@server.tool(annotations=ADD)
async def create_scheduled_workout(
    ctx: Context,
    day: Annotated[date, Field(description="YYYY-MM-DD, today or later")],
    name: Name | None = None,
    exercises: Exercises | None = None,
    template_id: Annotated[int | None, Field(description="Start from a workout in the library instead of exercises")] = None,
    location: Location | None = None,
    estimated_duration_minutes: PlannedMinutes = None,
    notes: Notes = None,
    if_day_taken: IfTaken = "stop",
) -> dict:
    """Plan a workout for one date. It shows in the app that day, ready to start. The weekly program stays the same.

    Give a name and exercises, or a template_id to copy.
    """
    if (exercises is None) == (template_id is None):
        raise ToolError("Give either exercises or template_id.")
    if exercises and not name:
        raise ToolError("Give the workout a name.")

    def work(db: Session, user: User) -> dict:
        if exercises:
            workout = WorkoutTemplateIn(name=name.strip(), exercises=_prescribed(db, user, exercises))
        else:
            workout = copy_of(load_template(db, user, template_id))
            workout.name = name.strip() if name else workout.name
        workout.notes = notes or workout.notes
        workout.estimated_duration_minutes = estimated_duration_minutes or workout.estimated_duration_minutes
        return _planned(db, user, plan_workout(db, user, day, workout, location, if_day_taken))

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def update_scheduled_workout(
    ctx: Context,
    scheduled_id: PlannedId,
    name: Name | None = None,
    exercises: Annotated[
        Exercises | None, Field(description="Replaces the whole list, so include the exercises that stay")
    ] = None,
    location: Location | None = None,
    estimated_duration_minutes: PlannedMinutes = None,
    notes: Notes = None,
) -> dict:
    """Change one planned workout that is not started. What you leave out stays. The weekly program stays the same.

    The id can change, so use the returned one afterwards.
    """

    def work(db: Session, user: User) -> dict:
        change: dict[str, Any] = {}
        if name:
            change["name"] = name.strip()
        if notes is not None:
            change["notes"] = notes or None
        if estimated_duration_minutes:
            change["estimated_duration_minutes"] = estimated_duration_minutes
        if exercises:
            change["exercises"] = _prescribed(db, user, exercises)
        if not change and not location:
            raise ToolError("Give at least one thing to change.")
        return _planned(db, user, change_planned(db, user, scheduled_id, change, location))

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def move_scheduled_workout(
    ctx: Context,
    scheduled_id: PlannedId,
    day: Annotated[date, Field(description="New date, YYYY-MM-DD, today or later")],
    if_day_taken: IfTaken = "stop",
) -> dict:
    """Move one planned or missed workout to another date. The id can change, so use the returned one afterwards."""
    return await run(
        ctx, lambda db, user: _planned(db, user, move_planned(db, user, scheduled_id, day, if_day_taken))
    )


@server.tool(annotations=CHANGE)
async def cancel_scheduled_workout(ctx: Context, scheduled_id: PlannedId) -> dict:
    """Take one planned workout off its date. The weekly program continues as usual the next week.

    Returns the cancelled plan. To bring it back, plan it again.
    """

    def work(db: Session, user: User) -> dict:
        cancelled = _planned(db, user, find_planned(db, user, scheduled_id))
        cancel_planned(db, user, scheduled_id)
        return {**cancelled, "id": None, "status": "cancelled"}

    return await run(ctx, work)


def _as_planned(db: Session, user: User, planned: Planned) -> list[CompletedExercise]:
    profile = get_or_create_profile(db, user)
    done = []
    for ex in load_template(db, user, planned.template_id)["exercises"]:
        exercise = get_exercise(db, user, ex["exercise_id"])
        if exercise.exercise_type in CARDIO_TYPES:
            first = ex["sets"][0] if ex["sets"] else {}
            done.append(
                CompletedExercise(
                    exercise,
                    duration_seconds=first.get("target_duration_seconds"),
                    distance_m=first.get("target_distance_m"),
                    notes=ex["notes"],
                )
            )
            continue
        sets = []
        for s in ex["sets"]:
            weightless = s["target_weight"] is None and exercise.exercise_type != "bodyweight"
            if not s["target_reps"] or s["max_reps"] or weightless:
                raise ToolError(
                    f"Nothing was logged: the plan for {exercise.name} has no exact reps and weight. "
                    "Ask the user what they did and give exercises."
                )
            sets.append(CompletedSet(s["target_reps"], to_kg(s["target_weight"], profile), None, s["set_type"]))
        done.append(CompletedExercise(exercise, sets=sets, notes=ex["notes"]))
    return done


@server.tool(annotations=ADD)
async def complete_scheduled_workout(
    ctx: Context,
    scheduled_id: PlannedId,
    exercises: Annotated[
        list[ExerciseInput] | None, Field(min_length=1, max_length=50, description="What was actually done")
    ] = None,
    done_as_planned: Annotated[
        bool, Field(description="Set true instead of exercises only if the user says they did all of it as planned")
    ] = False,
    duration_minutes: Minutes = None,
    notes: Notes = None,
    day: Annotated[
        date | None, Field(description="The day it was done. Leave out for its planned date, or today if that is later.")
    ] = None,
) -> dict:
    """Log a planned workout as done. Returns the logged workout with any personal records."""
    if bool(exercises) == done_as_planned:
        raise ToolError("Give either exercises or done_as_planned.")

    def work(db: Session, user: User) -> dict:
        planned = find_planned(db, user, scheduled_id)
        data = log_completed_session(
            db,
            user,
            name=planned.name,
            day=log_day(db, user, day or min(planned.date, user_today(db, user))),
            zone=user_zone(db, user),
            exercises=performed(db, user, exercises) if exercises else _as_planned(db, user, planned),
            duration=timedelta(minutes=duration_minutes) if duration_minutes else None,
            notes=notes,
            planned=planned,
        )
        return session_summary(data)

    return await run(ctx, work)


# The weekly program


def _program(data: dict | None) -> dict:
    return {
        "name": data["name"] if data else None,
        "notes": data["notes"] if data else None,
        "days": [
            {
                "weekday": WEEKDAYS[w["weekday"]],
                "template_id": w["template_id"],
                "name": (w["template"] or {}).get("name"),
            }
            for w in sorted(data["workouts"] if data else [], key=lambda w: (w["weekday"], w["position"]))
        ],
    }


@server.tool(annotations=READ)
async def get_weekly_program(ctx: Context) -> dict:
    """The program that repeats every week: which library workout is on which weekday."""
    return await run(ctx, lambda db, user: _program(active_program(db, user)))


class ProgramDay(BaseModel):
    weekday: Literal[WEEKDAYS]
    template_id: int = Field(description="From list_templates")


@server.tool(annotations=CHANGE)
async def set_weekly_program(
    ctx: Context,
    days: Annotated[list[ProgramDay], Field(max_length=21, description="The full week. Weekdays left out are rest days.")],
    name: Name | None = None,
) -> dict:
    """Replace the weekdays of the repeating program. For a change to one date only, use the scheduled workout tools."""

    def work(db: Session, user: User) -> dict:
        if len({(d.weekday, d.template_id) for d in days}) < len(days):
            raise ToolError("The same workout is on a weekday twice.")
        library = {t["id"] for t in load_templates(db, user)}
        unknown = sorted({d.template_id for d in days} - library)
        if unknown:
            raise ToolError(f"Nothing was changed: no library workout has id {unknown[0]}. See list_templates.")
        workouts = [
            ProgramWorkoutIn(template_id=d.template_id, weekday=WEEKDAYS.index(d.weekday), position=i)
            for i, d in enumerate(days)
        ]
        current = active_program(db, user)
        if not current:
            return _program(create_program(db, user, ProgramIn(name=(name or "My program").strip(), workouts=workouts)))
        change = ProgramIn(
            name=(name or current["name"]).strip(), notes=current["notes"], is_active=True, workouts=workouts
        )
        return _program(update_program(db, user, current["id"], change))

    return await run(ctx, work)


# The workout library


@server.tool(annotations=READ)
async def list_templates(ctx: Context) -> list[dict]:
    """The workouts in the user's library, which can be used in the weekly program or planned for a date."""

    def work(db: Session, user: User) -> list[dict]:
        return [
            {
                "id": t["id"],
                "name": t["name"],
                "estimated_duration_minutes": t["estimated_duration_minutes"],
                "exercises": [ex["exercise"]["name"] for ex in t["exercises"] if ex["exercise"]],
            }
            for t in load_templates(db, user)
        ]

    return await run(ctx, work)


def _template(data: dict) -> dict:
    return {"id": data["id"], **_prescription(data)}


@server.tool(annotations=READ)
async def get_template(ctx: Context, template_id: int) -> dict:
    """One library workout with its exercises and target sets."""
    return await run(ctx, lambda db, user: _template(load_template(db, user, template_id)))


def _free_name(db: Session, user: User, name: str, own_id: int | None = None) -> str:
    name = name.strip()
    for t in load_templates(db, user):
        if t["id"] != own_id and t["name"].casefold() == name.casefold():
            raise ToolError(f"Nothing was saved: the library already has '{t['name']}' (id {t['id']}).")
    return name


@server.tool(annotations=ADD, name="create_template")
async def new_template(
    ctx: Context,
    name: Name,
    exercises: Exercises,
    estimated_duration_minutes: PlannedMinutes = None,
    notes: Notes = None,
) -> dict:
    """Add a reusable workout to the library. To plan a single date, use create_scheduled_workout instead."""

    def work(db: Session, user: User) -> dict:
        payload = WorkoutTemplateIn(
            name=_free_name(db, user, name),
            notes=notes,
            estimated_duration_minutes=estimated_duration_minutes,
            exercises=_prescribed(db, user, exercises),
        )
        return _template(create_template(db, user, payload))

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def update_template(
    ctx: Context,
    template_id: int,
    name: Name | None = None,
    exercises: Annotated[
        Exercises | None, Field(description="Replaces the whole list, so include the exercises that stay")
    ] = None,
    estimated_duration_minutes: PlannedMinutes = None,
    notes: Notes = None,
) -> dict:
    """Change a library workout, on every day of the weekly program that uses it. What you leave out stays."""

    def work(db: Session, user: User) -> dict:
        current = load_template(db, user, template_id)
        payload = WorkoutTemplateIn(
            name=_free_name(db, user, name, template_id) if name else current["name"],
            notes=current["notes"] if notes is None else notes or None,
            estimated_duration_minutes=estimated_duration_minutes,
            exercises=_prescribed(db, user, exercises) if exercises else None,
        )
        return _template(save_template(db, user, template_id, payload))

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def delete_template(ctx: Context, template_id: int) -> dict:
    """Delete a library workout for good, and take it off the weekly program. Logged workouts stay."""

    def work(db: Session, user: User) -> dict:
        deleted = _template(load_template(db, user, template_id))
        remove_template(db, user, template_id)
        return {"deleted": deleted}

    return await run(ctx, work)
