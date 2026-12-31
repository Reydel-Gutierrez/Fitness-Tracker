import json
from datetime import timedelta

import pytest

from app.models.connector import ConnectorKey
from app.models.exercise import Exercise
from conftest import Muse, register

READ_TOOLS = {
    "get_overview", "get_weekly_report", "get_progress", "get_day", "list_workouts", "get_workout", "search_exercises",
    "list_schedule", "get_scheduled_workout", "get_weekly_program", "list_templates", "get_template", "list_goals",
}
ADD_TOOLS = {
    "log_meal", "log_body_measurement", "log_weekly_checkin", "log_workout", "create_scheduled_workout",
    "complete_scheduled_workout", "create_template", "create_goal", "create_exercise",
}
CHANGE_TOOLS = {
    "update_scheduled_workout", "move_scheduled_workout", "cancel_scheduled_workout", "set_weekly_program",
    "update_template", "delete_template", "update_workout", "delete_workout", "update_meal", "delete_meal",
    "update_measurement", "delete_measurement", "update_weekly_checkin", "update_nutrition_target", "update_goal",
    "delete_goal", "update_settings",
}


def test_key_is_shown_once_and_stored_hashed(client, db, account):
    headers, created = account
    listed = client.get("/api/connector-keys", headers=headers).json()
    assert [k["name"] for k in listed] == ["Muse"]
    assert "key" not in listed[0] and listed[0]["last_used_at"] is None
    assert created["key"] not in db.query(ConnectorKey).one().key_hash


def test_key_only_opens_the_connector(client, account, muse):
    headers, created = account
    as_key = {"Authorization": f"Bearer {created['key']}"}
    for path in ("/api/auth/me", "/api/export/json", "/api/connector-keys"):
        assert client.get(path, headers=as_key).status_code == 401
    # The app login does not open the connector either.
    assert client.post("/mcp", json={}, headers=headers).status_code == 401
    assert client.post("/mcp", json={}).status_code == 401
    assert client.get("/mcp", headers=muse.headers).status_code == 405


def test_removed_key_stops_working(client, account, muse):
    headers, created = account
    assert muse.rpc("tools/list").status_code == 200
    assert client.get("/api/connector-keys", headers=headers).json()[0]["last_used_at"]
    other, _ = register(client, "other@example.com")
    assert client.delete(f"/api/connector-keys/{created['id']}", headers=other).status_code == 404
    assert client.delete(f"/api/connector-keys/{created['id']}", headers=headers).status_code == 200
    assert muse.rpc("tools/list").status_code == 401


def test_unknown_time_zone_is_refused(client, account):
    res = client.post("/api/connector-keys", json={"timezone": "../etc/passwd"}, headers=account[0])
    assert res.status_code == 400


def test_tools_say_whether_they_change_data(muse):
    listed = {t["name"]: t["annotations"] for t in muse.rpc("tools/list").json()["result"]["tools"]}
    assert set(listed) == READ_TOOLS | ADD_TOOLS | CHANGE_TOOLS
    assert {n for n, a in listed.items() if a["readOnlyHint"]} == READ_TOOLS
    assert {n for n, a in listed.items() if a.get("destructiveHint")} == CHANGE_TOOLS


def test_entries_use_the_users_date(client, account, muse, today):
    assert muse.call("get_overview")["today"] == today.isoformat()
    day = muse.call("log_meal", name="Oatmeal", calories=350, meal="breakfast", protein_g=12)
    assert day["date"] == today.isoformat() and day["totals"]["calories"] == 350
    in_app = client.get(f"/api/nutrition/day?day={today}", headers=account[0]).json()
    assert [e["name"] for e in in_app["entries"]] == ["Oatmeal"]
    assert "in the future" in muse.call("log_meal", name="X", calories=1, meal="snack", day=str(today + timedelta(days=1)))


def test_repeated_calls_do_not_log_twice(muse):
    meal = {"name": "Eggs", "calories": 200, "meal": "lunch"}
    muse.call("log_meal", **meal)
    assert "Not logged" in muse.call("log_meal", **meal)
    assert len(muse.call("log_meal", **meal, allow_duplicate=True)["entries"]) == 2
    assert muse.call("log_body_measurement", weight=180.5)["weight"] == 180.5
    assert "Not logged" in muse.call("log_body_measurement", weight=180.5)
    workout = {"name": "Legs", "exercises": [{"exercise": "barbell squat", "sets": [{"reps": 5, "weight": 200}]}]}
    muse.call("log_workout", **workout)
    assert "Not logged" in muse.call("log_workout", **workout)
    assert len(muse.call("list_workouts")) == 1


def test_checkin_is_never_overwritten(client, account, muse):
    assert muse.call("log_weekly_checkin", energy=4, weight=181)["energy"] == 4
    assert "already has a check-in" in muse.call("log_weekly_checkin", energy=1)
    assert client.get("/api/checkins", headers=account[0]).json()[0]["energy"] == 4


def test_past_workout_keeps_its_date_and_duration(muse, today):
    day = today - timedelta(days=9)
    done = muse.call(
        "log_workout",
        name="Full body",
        day=str(day),
        duration_minutes=45,
        exercises=[
            {"exercise": "Barbell Squat", "sets": [{"reps": 5, "weight": 200}, {"reps": 5, "weight": 210, "rpe": 8}]},
            {"exercise": "Pullups", "sets": [{"reps": 8, "weight": 10}]},
            {"exercise": "Rowing", "duration_minutes": 10, "distance_m": 2000},
        ],
    )
    assert done["scheduled_date"] == day.isoformat() and done["duration_seconds"] == 2700
    assert done["total_volume"] == pytest.approx(5 * 200 + 5 * 210 + 8 * 10, abs=0.1)
    assert done["exercises"][1]["sets"][0]["added_weight"] == 10
    assert done["exercises"][2]["cardio"]["distance_m"] == 2000

    report = muse.call("get_weekly_report", week=str(day))
    assert report["training"]["completed"] == 1 and report["training"]["duration_seconds"] == 2700
    assert [s["exercise"] for s in muse.call("get_progress")["strength"]] == ["Barbell Squat"]


def test_workout_without_duration_is_unknown_not_zero(muse):
    done = muse.call("log_workout", name="A", exercises=[{"exercise": "Pullups", "sets": [{"reps": 8}]}])
    assert done["duration_seconds"] is None


def test_planned_workout_counts_as_done(client, db, account, muse, today):
    headers = account[0]
    squat = db.query(Exercise).filter_by(name="Barbell Squat").one().id
    template = client.post("/api/workouts", json={"name": "Leg day", "exercises": [{"exercise_id": squat, "sets": []}]}, headers=headers).json()
    program = {"name": "P", "is_active": True, "workouts": [{"template_id": template["id"], "weekday": today.weekday()}]}
    assert client.post("/api/programs", json=program, headers=headers).status_code == 200
    muse.call("log_workout", name="leg day", exercises=[{"exercise": "Barbell Squat", "sets": [{"reps": 5, "weight": 100}]}])
    workouts = muse.call("get_day")["workouts"]
    assert [(w["name"], w["status"]) for w in workouts] == [("Leg day", "completed")]


def test_bad_workout_logs_nothing(muse):
    unknown = muse.call("log_workout", name="A", exercises=[{"exercise": "Barbel Squat", "sets": [{"reps": 5}]}])
    assert "Barbell Squat" in unknown
    assert "duration or distance" in muse.call("log_workout", name="A", exercises=[{"exercise": "Rowing", "sets": [{"reps": 5}]}])
    assert "at least one set" in muse.call("log_workout", name="A", exercises=[{"exercise": "Pullups"}])
    assert muse.call("list_workouts") == []


def test_one_account_cannot_read_another(client, muse):
    workout = muse.call("log_workout", name="A", exercises=[{"exercise": "Pullups", "sets": [{"reps": 8}]}])
    _, key = register(client, "other@example.com")
    other = Muse(client, key["key"])
    assert "not found" in other.call("get_workout", workout_id=workout["id"])
    assert other.call("list_workouts") == []


def test_overview_leaves_out_account_details(muse):
    assert "muse@example.com" not in json.dumps(muse.call("get_overview"))


def test_report_keeps_weight_when_waist_is_logged_separately(muse, today):
    muse.call("log_body_measurement", weight=182, day=str(today - timedelta(days=7)))
    muse.call("log_body_measurement", weight=180)
    muse.call("log_body_measurement", waist=34)
    body = muse.call("get_weekly_report")["body"]
    assert (body["weight"], body["weight_prev"], body["waist"]) == (180, 182, 34)
