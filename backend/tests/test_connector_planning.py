from datetime import timedelta

import pytest

from app.models.exercise import Exercise
from app.models.plan import PlannedWorkout
from app.models.workout import WorkoutTemplate
from conftest import Muse, register

SQUAT = {"exercise": "Barbell Squat", "sets": [{"count": 3, "reps": 5, "weight": 200, "rpe": 8}]}
PULL = {"exercise": "Pullups", "sets": [{"reps": 8, "max_reps": 12, "weight": 10}], "notes": "Slow", "rest_seconds": 60}
ROW = {"exercise": "Rowing", "duration_minutes": 10, "distance_m": 2000}


@pytest.fixture()
def app(client, account):
    """The app's own API, as the phone uses it."""

    class App:
        def get(self, path):
            res = client.get(path, headers=account[0])
            assert res.status_code == 200, res.text
            return res.json()

        def send(self, method, path, body=None):
            res = client.request(method, path, json=body, headers=account[0])
            assert res.status_code == 200, res.text
            return res.json()

        def day(self, day):
            return [(i["name"], i["status"]) for i in self.get(f"/api/sessions/calendar?start={day}&end={day}")]

    return App()


@pytest.fixture()
def leg_day(app, muse, today):
    """A program with one workout, on today's weekday."""
    template = muse.call("create_template", name="Leg day", exercises=[SQUAT])
    weekday = muse.call("list_schedule", start=str(today))  # empty, so nothing is planned yet
    assert weekday == []
    muse.call("set_weekly_program", days=[{"weekday": today.strftime("%A").lower(), "template_id": template["id"]}])
    return template


def test_plan_shows_in_the_app_and_starts(app, muse, today):
    plan = muse.call(
        "create_scheduled_workout", day=str(today), name="Push", exercises=[SQUAT, PULL, ROW], location="gym", notes="Go easy"
    )
    assert plan["status"] == "scheduled" and plan["from_weekly_program"] is False
    assert [e["exercise"] for e in plan["exercises"]] == ["Barbell Squat", "Pullups", "Rowing"]
    assert len(plan["exercises"][0]["sets"]) == 3 and plan["exercises"][0]["sets"][0]["weight"] == 200
    assert plan["exercises"][1]["sets"][0] == {
        "set_type": "working", "reps": 8, "max_reps": 12, "weight": 10, "rest_seconds": 60,
    }
    assert (plan["exercises"][2]["duration_minutes"], plan["exercises"][2]["distance_m"]) == (10, 2000)

    shown = app.get("/api/analytics/today")
    assert shown["is_rest_day"] is False and shown["planned_workout"]["location"] == "gym"
    assert shown["planned_workout"]["template"]["notes"] == "Go easy"
    # It is not a reusable workout.
    assert app.get("/api/workouts") == [] and muse.call("list_templates") == []

    session = app.send("POST", "/api/sessions", {"template_id": shown["planned_workout"]["template_id"], "source": "scheduled"})
    squat, pull, row = session["exercises"]
    assert (squat["sets"][0]["weight"], squat["sets"][0]["reps"], squat["sets"][0]["target_rpe"]) == (200, 5, 8)
    assert (pull["sets"][0]["weight"], pull["sets"][0]["added_weight"], pull["notes"]) == (None, 10, "Slow")
    assert row["cardio"]["target_duration_seconds"] == 600
    assert app.day(today) == [("Push", "in_progress")]
    assert "in progress" in muse.call("cancel_scheduled_workout", scheduled_id=plan["id"])
    app.send("POST", f"/api/sessions/{session['id']}/finish", {})
    assert muse.call("get_scheduled_workout", scheduled_id=plan["id"])[0]["workout_id"] == session["id"]
    assert app.day(today) == [("Push", "completed")]


def test_taken_day_stops_unless_told(app, muse, today, leg_day):
    new = {"day": str(today), "name": "Push", "exercises": [PULL]}
    assert "already has Leg day (program-" in muse.call("create_scheduled_workout", **new)
    assert app.day(today) == [("Leg day", "scheduled")]
    muse.call("create_scheduled_workout", **new, if_day_taken="replace")
    assert app.day(today) == [("Push", "scheduled")]
    assert app.day(today + timedelta(days=7)) == [("Leg day", "scheduled")]
    muse.call("create_scheduled_workout", day=str(today), template_id=leg_day["id"], if_day_taken="add")
    assert app.day(today) == [("Push", "scheduled"), ("Leg day", "scheduled")]


def test_move_one_day_of_the_program(app, muse, today, leg_day):
    tomorrow = today + timedelta(days=1)
    [planned] = muse.call("get_scheduled_workout")
    assert planned["from_weekly_program"] is True
    moved = muse.call("move_scheduled_workout", scheduled_id=planned["id"], day=str(tomorrow))
    assert moved["date"] == str(tomorrow) and moved["exercises"] == planned["exercises"]
    assert app.day(today) == [] and app.day(tomorrow) == [("Leg day", "scheduled")]
    assert app.day(today + timedelta(days=7)) == [("Leg day", "scheduled")]
    assert app.get("/api/analytics/today")["is_rest_day"] is True
    assert "No planned workout" in muse.call("move_scheduled_workout", scheduled_id=planned["id"], day=str(tomorrow))
    # Saving the program again must not bring the moved day back.
    program = app.get("/api/programs/active")
    days = [{"template_id": w["template_id"], "weekday": w["weekday"]} for w in program["workouts"]]
    app.send("PUT", f"/api/programs/{program['id']}", {"name": "P", "workouts": days})
    assert app.day(today) == []
    # Cancelling the moved workout does not bring it back either.
    muse.call("cancel_scheduled_workout", scheduled_id=moved["id"])
    assert app.day(today) == [] and app.day(tomorrow) == []


def test_missed_workout_can_move_to_today(app, muse, today):
    yesterday = today - timedelta(days=1)
    template = muse.call("create_template", name="Leg day", exercises=[SQUAT])
    muse.call("set_weekly_program", days=[{"weekday": yesterday.strftime("%A").lower(), "template_id": template["id"]}])
    [missed] = muse.call("list_schedule", start=str(yesterday), end=str(yesterday))
    assert missed["status"] == "missed"
    muse.call("move_scheduled_workout", scheduled_id=missed["id"], day=str(today))
    assert app.day(yesterday) == [] and app.day(today) == [("Leg day", "scheduled")]


def test_update_changes_one_date_only(app, muse, today, leg_day):
    [planned] = muse.call("get_scheduled_workout")
    updated = muse.call("update_scheduled_workout", scheduled_id=planned["id"], exercises=[PULL], notes="Light")
    assert [e["exercise"] for e in updated["exercises"]] == ["Pullups"]
    assert (updated["name"], updated["notes"]) == ("Leg day", "Light")
    again = muse.call("update_scheduled_workout", scheduled_id=updated["id"], location="home")
    assert (again["id"], again["location"], again["notes"]) == (updated["id"], "home", "Light")
    assert [e["exercise"] for e in again["exercises"]] == ["Pullups"]
    assert app.day(today) == [("Leg day", "scheduled")]
    assert [e["exercise"] for e in muse.call("get_template", template_id=leg_day["id"])["exercises"]] == ["Barbell Squat"]


def test_cancel_one_day_of_the_program(app, muse, today, leg_day):
    [planned] = muse.call("get_scheduled_workout")
    assert muse.call("cancel_scheduled_workout", scheduled_id=planned["id"])["status"] == "cancelled"
    assert app.day(today) == []
    assert muse.call("get_weekly_report")["training"]["scheduled"] == 0
    assert app.get("/api/analytics/dashboard")["cards"]["scheduled_this_week"] == 0


def test_app_can_take_a_plan_off_a_day(app, muse, db, today):
    plan = muse.call("create_scheduled_workout", day=str(today), name="Push", exercises=[PULL])
    app.send("DELETE", f"/api/sessions/planned/{plan['id']}")
    assert app.day(today) == []
    assert db.query(PlannedWorkout).count() == 0 and db.query(WorkoutTemplate).count() == 0
    # The id of a removed plan is not given to the next one.
    assert muse.call("create_scheduled_workout", day=str(today), name="Pull", exercises=[PULL])["id"] != plan["id"]


def test_complete_with_actual_sets(app, muse, today, leg_day):
    [planned] = muse.call("get_scheduled_workout")
    actual = [{"exercise": "Barbell Squat", "sets": [{"reps": 4, "weight": 205, "rpe": 9}]}]
    done = muse.call("complete_scheduled_workout", scheduled_id=planned["id"], exercises=actual, duration_minutes=40)
    assert done["exercises"][0]["sets"] == [{"set_type": "working", "weight": 205, "reps": 4, "rpe": 9}]
    assert app.day(today) == [("Leg day", "completed")]
    assert "already completed" in muse.call("complete_scheduled_workout", scheduled_id=planned["id"], done_as_planned=True)
    # Deleting the log opens the plan again.
    muse.call("delete_workout", workout_id=done["id"])
    assert app.day(today) == [("Leg day", "scheduled")]


def test_complete_as_planned_never_invents_numbers(muse, today):
    exact = muse.call("create_scheduled_workout", day=str(today), name="A", exercises=[SQUAT, ROW])
    done = muse.call("complete_scheduled_workout", scheduled_id=exact["id"], done_as_planned=True)
    assert [s["reps"] for s in done["exercises"][0]["sets"]] == [5, 5, 5]
    assert "rpe" not in done["exercises"][0]["sets"][0]
    assert done["exercises"][1]["cardio"]["duration_seconds"] == 600
    ranged = muse.call("create_scheduled_workout", day=str(today), name="B", exercises=[PULL])
    assert "no exact reps" in muse.call("complete_scheduled_workout", scheduled_id=ranged["id"], done_as_planned=True)


def test_complete_on_another_day_moves_the_plan(app, muse, today):
    tomorrow = today + timedelta(days=1)
    plan = muse.call("create_scheduled_workout", day=str(tomorrow), name="Push", exercises=[SQUAT])
    muse.call("complete_scheduled_workout", scheduled_id=plan["id"], done_as_planned=True)
    assert app.day(today) == [("Push", "completed")] and app.day(tomorrow) == []


def test_complete_does_not_overwrite_sets_from_the_app(app, muse, today):
    plan = muse.call("create_scheduled_workout", day=str(today), name="Push", exercises=[SQUAT])
    template = app.get("/api/analytics/today")["planned_workout"]["template_id"]
    session = app.send("POST", "/api/sessions", {"template_id": template})
    first = session["exercises"][0]["sets"][0]["id"]
    app.send("PATCH", f"/api/sessions/{session['id']}/sets/{first}", {"completed": True})
    assert "already has finished sets" in muse.call("complete_scheduled_workout", scheduled_id=plan["id"], done_as_planned=True)
    app.send("PATCH", f"/api/sessions/{session['id']}/sets/{first}", {"completed": False})
    muse.call("complete_scheduled_workout", scheduled_id=plan["id"], done_as_planned=True)
    assert app.day(today) == [("Push", "completed")]


def test_bad_plans_change_nothing(app, muse, today, leg_day):
    base = {"day": str(today), "name": "X", "if_day_taken": "replace"}
    assert "Closest matches" in muse.call("create_scheduled_workout", **base, exercises=[{**SQUAT, "exercise": "Barbel Squat"}])
    assert "needs duration" in muse.call("create_scheduled_workout", **base, exercises=[{**SQUAT, "exercise": "Rowing"}])
    assert "at least one set" in muse.call("create_scheduled_workout", **base, exercises=[{"exercise": "Pullups"}])
    past = {**base, "day": str(today - timedelta(days=1))}
    assert "in the past" in muse.call("create_scheduled_workout", **past, exercises=[SQUAT])
    assert "either" in muse.call("create_scheduled_workout", **base)
    for bad in ("plan-999", "program-1-nope", "x", "plan-99999999999999999999999"):
        assert "No planned workout" in muse.call("cancel_scheduled_workout", scheduled_id=bad)
    assert app.day(today) == [("Leg day", "scheduled")]


def test_exercise_can_be_given_by_id(db, muse, today):
    squat = db.query(Exercise).filter_by(name="Barbell Squat").one().id
    plan = muse.call("create_scheduled_workout", day=str(today), name="A", exercises=[{**SQUAT, "exercise": str(squat)}])
    assert plan["exercises"][0]["exercise"] == "Barbell Squat"


def test_deleting_a_template_forgets_its_cancelled_days(app, db, muse, today, leg_day):
    [planned] = muse.call("get_scheduled_workout")
    muse.call("cancel_scheduled_workout", scheduled_id=planned["id"])
    muse.call("delete_template", template_id=leg_day["id"])
    assert db.query(PlannedWorkout).count() == 0
    # SQLite gives the new template the old id. It must show up.
    new = muse.call("create_template", name="New", exercises=[SQUAT])
    muse.call("set_weekly_program", days=[{"weekday": today.strftime("%A").lower(), "template_id": new["id"]}])
    assert app.day(today) == [("New", "scheduled")]


def test_other_accounts_plans_are_out_of_reach(client, muse, today, leg_day):
    [planned] = muse.call("get_scheduled_workout")
    mine = muse.call("create_scheduled_workout", day=str(today), name="A", exercises=[SQUAT], if_day_taken="add")
    _, key = register(client, "other@example.com")
    other = Muse(client, key["key"])
    for ref in (planned["id"], mine["id"]):
        assert "No planned workout" in other.call("cancel_scheduled_workout", scheduled_id=ref)
        assert "No planned workout" in other.call("get_scheduled_workout", scheduled_id=ref)
    assert "not found" in other.call("create_scheduled_workout", day=str(today), template_id=leg_day["id"])
    assert "no library workout" in other.call("set_weekly_program", days=[{"weekday": "monday", "template_id": leg_day["id"]}])
    assert "not found" in other.call("delete_template", template_id=leg_day["id"])
    assert other.call("list_schedule") == []


def test_templates(muse):
    made = muse.call("create_template", name="Push", exercises=[SQUAT, PULL], estimated_duration_minutes=45, notes="N")
    assert "already has 'Push'" in muse.call("create_template", name="push", exercises=[SQUAT])
    renamed = muse.call("update_template", template_id=made["id"], name="Push A")
    assert (renamed["name"], renamed["notes"], renamed["estimated_duration_minutes"]) == ("Push A", "N", 45)
    assert renamed["exercises"] == made["exercises"]
    assert [t["exercises"] for t in muse.call("list_templates")] == [["Barbell Squat", "Pullups"]]
    assert muse.call("delete_template", template_id=made["id"])["deleted"]["name"] == "Push A"
    assert muse.call("list_templates") == []
