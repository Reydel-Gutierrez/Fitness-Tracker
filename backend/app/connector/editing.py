"""Tools that correct logged entries, and manage goals, targets, settings and custom exercises."""

from datetime import date, timedelta
from typing import Annotated, Any, Literal

from mcp.server.fastmcp import Context
from mcp.server.fastmcp.exceptions import ToolError
from pydantic import Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.connector.tools import (
    ADD,
    CHANGE,
    READ,
    Amount,
    ExerciseInput,
    ExerciseRef,
    Length,
    Minutes,
    Notes,
    Rating,
    Weight,
    find_exercise,
    log_day,
    performed,
    run,
    server,
    session_summary,
)
from app.lib.time import zone_named
from app.models.exercise import Exercise
from app.models.nutrition import NutritionEntry
from app.models.user import User
from app.schemas.auth import ProfileIn
from app.schemas.body import GoalIn
from app.schemas.nutrition import NutritionEntryIn, NutritionTargetIn
from app.schemas.training import ExerciseIn
from app.services import body_service, goal_service, nutrition_service, session_service
from app.services.connector_service import user_today, user_zone
from app.services.exercise_service import create_exercise as add_exercise
from app.services.exercise_service import find_exercises
from app.services.profile_service import update_profile
from app.services.report_service import update_checkin
from app.services.units_service import get_or_create_profile
from app.connector.planning import WEEKDAYS

NewDay = Annotated[date | None, Field(description="Correct the date, YYYY-MM-DD")]
Name = Annotated[str, Field(min_length=1, max_length=200, pattern=r"\S")]


def _given(**values: Any) -> dict[str, Any]:
    changes = {k: v for k, v in values.items() if v is not None}
    if not changes:
        raise ToolError("Give at least one thing to change.")
    return changes


# Logged entries


@server.tool(annotations=CHANGE)
async def update_workout(
    ctx: Context,
    workout_id: Annotated[int, Field(description="From list_workouts, or workout_id in list_schedule")],
    name: Name | None = None,
    exercises: Annotated[
        list[ExerciseInput] | None,
        Field(min_length=1, max_length=50, description="Replaces everything done, so include what was right"),
    ] = None,
    duration_minutes: Minutes = None,
    notes: Notes = None,
    day: NewDay = None,
) -> dict:
    """Correct a finished workout. What you leave out stays. Get it with get_workout first."""
    _given(name=name, exercises=exercises, duration=duration_minutes, notes=notes, day=day)

    def work(db: Session, user: User) -> dict:
        data = session_service.update_completed_session(
            db,
            user,
            workout_id,
            zone=user_zone(db, user),
            name=name.strip() if name else None,
            day=log_day(db, user, day) if day else None,
            exercises=performed(db, user, exercises) if exercises else None,
            duration=timedelta(minutes=duration_minutes) if duration_minutes else None,
            notes=notes,
        )
        return session_summary(data)

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def delete_workout(ctx: Context, workout_id: int) -> dict:
    """Delete a logged or unfinished workout and all its sets for good. If it was planned, the plan stays."""

    def work(db: Session, user: User) -> dict:
        deleted = session_summary(session_service.get_session(db, user, workout_id))
        session_service.delete_session(db, user, workout_id)
        return {"deleted": deleted}

    return await run(ctx, work)


def _entry(db: Session, user: User, entry_id: int) -> NutritionEntry:
    entry = db.get(NutritionEntry, entry_id)
    if not entry or entry.user_id != user.id:
        raise ToolError("Entry not found. Food entry ids are in get_day.")
    return entry


@server.tool(annotations=CHANGE)
async def update_meal(
    ctx: Context,
    entry_id: Annotated[int, Field(description="The food entry's id from get_day")],
    name: Name | None = None,
    calories: Annotated[float | None, Field(ge=0, le=20000)] = None,
    meal: Literal["breakfast", "lunch", "dinner", "snack"] | None = None,
    protein_g: Amount = None,
    carbs_g: Amount = None,
    fat_g: Amount = None,
    fiber_g: Amount = None,
    day: NewDay = None,
) -> dict:
    """Correct one food entry. What you leave out stays. Returns the day it is on."""
    changes = _given(
        name=name, calories=calories, meal=meal, protein_g=protein_g, carbs_g=carbs_g, fat_g=fat_g, fiber_g=fiber_g,
        logged_on=day,
    )

    def work(db: Session, user: User) -> dict:
        entry = _entry(db, user, entry_id)
        if day:
            log_day(db, user, day)
        payload = NutritionEntryIn(**{"meal": entry.meal, "quantity": entry.quantity, **changes})
        return nutrition_service.update_entry(db, user, entry_id, payload)

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def delete_meal(
    ctx: Context, entry_id: Annotated[int, Field(description="The food entry's id from get_day")]
) -> dict:
    """Delete one food entry for good. Returns what is left on that day."""

    def work(db: Session, user: User) -> dict:
        _entry(db, user, entry_id)
        return nutrition_service.delete_entry(db, user, entry_id)

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def update_measurement(
    ctx: Context,
    measurement_id: Annotated[int, Field(description="The measurement's id from get_day")],
    weight: Weight = None,
    body_fat_pct: Annotated[float | None, Field(gt=0, le=80)] = None,
    waist: Length = None,
    chest: Length = None,
    neck: Length = None,
    left_arm: Length = None,
    right_arm: Length = None,
    hips: Length = None,
    left_thigh: Length = None,
    right_thigh: Length = None,
    left_calf: Length = None,
    right_calf: Length = None,
    notes: Notes = None,
    day: NewDay = None,
) -> dict:
    """Correct one body measurement entry. What you leave out stays."""
    values = {
        "weight": weight, "body_fat_pct": body_fat_pct, "waist": waist, "chest": chest, "neck": neck,
        "left_arm": left_arm, "right_arm": right_arm, "hips": hips, "left_thigh": left_thigh,
        "right_thigh": right_thigh, "left_calf": left_calf, "right_calf": right_calf,
    }
    _given(**values, notes=notes, day=day)

    def work(db: Session, user: User) -> dict:
        when = log_day(db, user, day) if day else None
        changes = {k: v for k, v in values.items() if v is not None}
        return body_service.update_measurement(db, user, measurement_id, changes, when, notes)

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def delete_measurement(ctx: Context, measurement_id: int) -> dict:
    """Delete one body measurement entry for good."""

    def work(db: Session, user: User) -> dict:
        found = [m for m in body_service.list_measurements(db, user) if m["id"] == measurement_id]
        body_service.delete_measurement(db, user, measurement_id)
        return {"deleted": found[0]}

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def update_weekly_checkin(
    ctx: Context,
    energy: Rating = None,
    sleep_quality: Rating = None,
    stress: Rating = None,
    training_satisfaction: Rating = None,
    weight: Weight = None,
    waist: Length = None,
    notes: Notes = None,
    day: Annotated[date | None, Field(description="Any day in the week of the check-in. Leave out for this week.")] = None,
) -> dict:
    """Correct a weekly check-in. What you leave out stays."""
    ratings = {
        "energy": energy, "sleep_quality": sleep_quality, "stress": stress,
        "training_satisfaction": training_satisfaction, "notes": notes,
    }
    _given(**ratings, weight=weight, waist=waist)

    def work(db: Session, user: User) -> dict:
        return update_checkin(
            db,
            user,
            day or user_today(db, user),
            {k: v for k, v in ratings.items() if v is not None},
            {k: v for k, v in {"weight": weight, "waist": waist}.items() if v is not None},
        )

    return await run(ctx, work)


# Goals and targets


@server.tool(annotations=CHANGE)
async def update_nutrition_target(
    ctx: Context,
    calories: Annotated[float | None, Field(ge=500, le=15000, description="Per day")] = None,
    protein_g: Annotated[float | None, Field(ge=0, le=1000)] = None,
    carbs_g: Annotated[float | None, Field(ge=0, le=2000)] = None,
    fat_g: Annotated[float | None, Field(ge=0, le=1000)] = None,
) -> dict:
    """Change the daily nutrition target. What you leave out stays."""
    changes = _given(calories=calories, protein_g=protein_g, carbs_g=carbs_g, fat_g=fat_g)

    def work(db: Session, user: User) -> dict:
        target = nutrition_service.get_or_create_target(db, user)
        current = {k: getattr(target, k) for k in ("calories", "protein_g", "carbs_g", "fat_g")}
        return nutrition_service.update_target(db, user, NutritionTargetIn(**{**current, **changes}))

    return await run(ctx, work)


GoalType = Literal[
    "weight", "body_measurement", "workout_frequency", "strength", "cardio", "nutrition", "custom"
]
GoalValue = Annotated[float | None, Field(ge=-1_000_000, le=1_000_000)]
Unit = Annotated[str | None, Field(max_length=32, description="For example lb, in, workouts, min")]


@server.tool(annotations=READ)
async def list_goals(ctx: Context) -> list[dict]:
    """The user's goals with start, current and target values and progress."""
    return await run(ctx, goal_service.list_goals)


@server.tool(annotations=ADD)
async def create_goal(
    ctx: Context,
    type: GoalType,
    name: Name,
    target_value: GoalValue = None,
    start_value: GoalValue = None,
    current_value: GoalValue = None,
    unit: Unit = None,
    target_date: date | None = None,
    exercise: Annotated[ExerciseRef | None, Field(description="For a strength goal")] = None,
    notes: Notes = None,
) -> dict:
    """Add a goal. It shows on the Goals and Today screens."""

    def work(db: Session, user: User) -> dict:
        title = name.strip()
        for goal in goal_service.list_goals(db, user):
            if goal["status"] == "active" and goal["name"].casefold() == title.casefold():
                raise ToolError(f"Nothing was saved: '{goal['name']}' is already an active goal (id {goal['id']}).")
        payload = GoalIn(
            type=type,
            name=title,
            start_value=start_value,
            current_value=current_value,
            target_value=target_value,
            unit=unit,
            target_date=target_date,
            exercise_id=find_exercise(db, user, exercise).id if exercise else None,
            notes=notes,
        )
        return goal_service.create_goal(db, user, payload)

    return await run(ctx, work)


def _goal(db: Session, user: User, goal_id: int) -> dict:
    goal = next((g for g in goal_service.list_goals(db, user) if g["id"] == goal_id), None)
    if not goal:
        raise ToolError("Goal not found. See list_goals.")
    return goal


@server.tool(annotations=CHANGE)
async def update_goal(
    ctx: Context,
    goal_id: int,
    name: Name | None = None,
    target_value: GoalValue = None,
    start_value: GoalValue = None,
    current_value: GoalValue = None,
    unit: Unit = None,
    target_date: date | None = None,
    status: Annotated[
        Literal["active", "completed", "paused"] | None, Field(description="Only active goals show on Today")
    ] = None,
    notes: Notes = None,
) -> dict:
    """Change a goal or its current value. What you leave out stays."""
    changes = _given(
        name=name, target_value=target_value, start_value=start_value, current_value=current_value, unit=unit,
        target_date=target_date, status=status, notes=notes,
    )

    def work(db: Session, user: User) -> dict:
        current = _goal(db, user, goal_id)
        payload = GoalIn(**{**{k: current[k] for k in GoalIn.model_fields}, **changes})
        return goal_service.update_goal(db, user, goal_id, payload)

    return await run(ctx, work)


@server.tool(annotations=CHANGE)
async def delete_goal(ctx: Context, goal_id: int) -> dict:
    """Delete a goal for good. For one that is reached, set its status to completed instead."""

    def work(db: Session, user: User) -> dict:
        deleted = _goal(db, user, goal_id)
        goal_service.delete_goal(db, user, goal_id)
        return {"deleted": deleted}

    return await run(ctx, work)


# Settings and exercises


@server.tool(annotations=CHANGE)
async def update_settings(
    ctx: Context,
    primary_goal: Literal[
        "lose_fat", "build_muscle", "build_strength", "body_recomposition", "improve_endurance", "general_fitness"
    ]
    | None = None,
    checkin_weekday: Annotated[Literal[WEEKDAYS] | None, Field(description="Day of the weekly check-in")] = None,
    weight_unit: Literal["lb", "kg"] | None = None,
    length_unit: Literal["in", "cm"] | None = None,
    timezone: Annotated[str | None, Field(max_length=64, description="For example America/New_York")] = None,
) -> dict:
    """Change the primary goal, check-in day, units or time zone. Logged weights and
    lengths are converted. Goal values are not, so correct those too."""
    _given(goal=primary_goal, day=checkin_weekday, weight=weight_unit, length=length_unit, zone=timezone)
    if timezone and not zone_named(timezone):
        raise ToolError(f"Unknown time zone '{timezone}'. Use a name such as America/New_York.")

    def work(db: Session, user: User) -> dict:
        payload = ProfileIn(
            primary_goal=primary_goal,
            checkin_weekday=WEEKDAYS.index(checkin_weekday) if checkin_weekday else None,
            weight_unit=weight_unit,
            length_unit=length_unit,
            timezone=timezone,
        )
        update_profile(db, user, payload)
        profile = get_or_create_profile(db, user)
        return {
            "primary_goal": profile.primary_goal,
            "checkin_weekday": WEEKDAYS[profile.checkin_weekday],
            "weight_unit": profile.weight_unit,
            "length_unit": profile.length_unit,
            "timezone": profile.timezone,
        }

    return await run(ctx, work)


@server.tool(annotations=ADD)
async def create_exercise(
    ctx: Context,
    name: Name,
    type: Annotated[
        Literal["strength", "bodyweight", "cardio", "timed", "distance"],
        Field(description="Strength and bodyweight use sets. The others use a duration or distance."),
    ],
    primary_muscles: Annotated[list[str], Field(max_length=10)] = [],
    equipment: Annotated[list[str], Field(max_length=10)] = [],
    instructions: Annotated[str | None, Field(max_length=5000, description="One step per line")] = None,
) -> dict:
    """Add a custom exercise when search_exercises has nothing that fits."""

    def work(db: Session, user: User) -> dict:
        title = " ".join(name.split())
        matches = find_exercises(db, user, title, limit=1)
        if matches and matches[0].name.casefold() == title.casefold():
            raise ToolError(f"Nothing was saved: '{matches[0].name}' is already in the library (id {matches[0].id}).")
        payload = ExerciseIn(
            name=title, exercise_type=type, primary_muscles=primary_muscles, equipment=equipment, instructions=instructions
        )
        # An exercise deleted in the app keeps its name in the database.
        old = select(Exercise.id).where(Exercise.user_id == user.id, Exercise.name.ilike(title))
        if db.scalars(old).first():
            raise ToolError("Nothing was saved: the user deleted an exercise with that name. Use a different name.")
        row = add_exercise(db, user, payload)
        return {"id": row["id"], "name": row["name"], "type": row["exercise_type"], "muscles": row["primary_muscles"]}

    return await run(ctx, work)
