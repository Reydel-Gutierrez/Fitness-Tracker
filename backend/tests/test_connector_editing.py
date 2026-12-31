from datetime import timedelta

import pytest

from app.models.checkin import ProgressionRecommendation
from app.models.session import PerformedSet
from conftest import Muse, register

SETS = [{"exercise": "Barbell Squat", "sets": [{"reps": 5, "weight": 200}]}]


def test_update_workout_changes_only_what_is_given(muse, today):
    made = muse.call("log_workout", name="Legs", exercises=SETS, duration_minutes=30, notes="N")
    moved = muse.call("update_workout", workout_id=made["id"], day=str(today - timedelta(days=2)), name="Leg day")
    assert moved["scheduled_date"] == str(today - timedelta(days=2)) and moved["name"] == "Leg day"
    assert (moved["duration_seconds"], moved["notes"], moved["exercises"]) == (1800, "N", made["exercises"])
    fixed = muse.call(
        "update_workout", workout_id=made["id"], exercises=[{"exercise": "Pullups", "sets": [{"reps": 9}]}], notes=""
    )
    assert [e["exercise"] for e in fixed["exercises"]] == ["Pullups"] and fixed["notes"] is None
    assert "in the future" in muse.call("update_workout", workout_id=made["id"], day=str(today + timedelta(days=1)))
    assert "at least one thing" in muse.call("update_workout", workout_id=made["id"])


def test_moving_a_planned_workout_moves_its_plan(muse, today):
    plan = muse.call("create_scheduled_workout", day=str(today), name="A", exercises=SETS)
    done = muse.call("complete_scheduled_workout", scheduled_id=plan["id"], done_as_planned=True)
    muse.call("update_workout", workout_id=done["id"], day=str(today - timedelta(days=1)))
    days = muse.call("list_schedule", start=str(today - timedelta(days=1)), end=str(today))
    assert [(d["date"], d["status"]) for d in days] == [(str(today - timedelta(days=1)), "completed")]


def test_delete_workout_removes_everything_from_it(client, db, account, muse):
    squat = muse.call("search_exercises", query="Barbell Squat")[0]["id"]
    session = client.post("/api/sessions", json={"name": "Quick", "exercise_ids": [squat]}, headers=account[0]).json()
    assert "not finished" in muse.call("update_workout", workout_id=session["id"], name="X")
    url = f"/api/sessions/{session['id']}"
    one = session["exercises"][0]["sets"][0]["id"]
    client.patch(f"{url}/sets/{one}", json={"weight": 100, "reps": 8, "completed": True}, headers=account[0])
    client.post(f"{url}/finish", json={}, headers=account[0])
    assert db.query(ProgressionRecommendation).count() == 1
    assert muse.call("delete_workout", workout_id=session["id"])["deleted"]["name"] == "Quick"
    assert db.query(ProgressionRecommendation).count() == 0 and db.query(PerformedSet).count() == 0
    assert "not found" in muse.call("get_workout", workout_id=session["id"])


def test_meals(muse, today):
    entry = muse.call("log_meal", name="Eggs", calories=200, meal="lunch", protein_g=12)["entries"][0]
    day = muse.call("update_meal", entry_id=entry["id"], calories=150)
    changed = day["entries"][0]
    assert (changed["calories"], changed["meal"], changed["protein_g"], changed["name"]) == (150, "lunch", 12, "Eggs")
    yesterday = str(today - timedelta(days=1))
    assert muse.call("update_meal", entry_id=entry["id"], day=yesterday)["date"] == yesterday
    assert muse.call("get_day")["nutrition"]["entries"] == []
    assert muse.call("delete_meal", entry_id=entry["id"])["entries"] == []
    assert "not found" in muse.call("delete_meal", entry_id=entry["id"])


def test_measurements(muse, today):
    made = muse.call("log_body_measurement", weight=191.3, waist=34, notes="N")
    fixed = muse.call("update_measurement", measurement_id=made["id"], body_fat_pct=20.6)
    assert (fixed["weight"], fixed["waist"], fixed["body_fat_pct"], fixed["notes"]) == (191.3, 34, 20.6, "N")
    assert muse.call("update_measurement", measurement_id=made["id"], day=str(today - timedelta(days=3)))["weight"] == 191.3
    assert muse.call("delete_measurement", measurement_id=made["id"])["deleted"]["weight"] == 191.3
    assert "not found" in muse.call("delete_measurement", measurement_id=made["id"])


def test_checkin(muse):
    assert "no check-in yet" in muse.call("update_weekly_checkin", energy=3)
    muse.call("log_weekly_checkin", energy=4, stress=2, weight=181)
    fixed = muse.call("update_weekly_checkin", stress=5, waist=33)
    assert (fixed["energy"], fixed["stress"]) == (4, 5)
    assert (fixed["measurement"]["weight"], fixed["measurement"]["waist"]) == (181, 33)
    day = muse.call("get_day")
    assert day["weekly_checkin"]["stress"] == 5
    # The check-in stays when its measurement is deleted, and can get a new one.
    muse.call("delete_measurement", measurement_id=day["measurements"][0]["id"])
    assert muse.call("get_day")["weekly_checkin"]["measurement"] is None
    assert muse.call("update_weekly_checkin", weight=180)["measurement"]["weight"] == 180


def test_goals_and_targets(muse):
    goal = muse.call("create_goal", type="weight", name="Reach 180", start_value=191.3, target_value=180, unit="lb", target_date="2027-06-01")
    assert goal["progress_pct"] == 0
    assert "already an active goal" in muse.call("create_goal", type="weight", name="reach 180")
    changed = muse.call("update_goal", goal_id=goal["id"], current_value=185)
    assert (changed["target_value"], changed["target_date"], changed["current_value"]) == (180, "2027-06-01", 185)
    assert muse.call("update_goal", goal_id=goal["id"], status="completed")["status"] == "completed"
    assert [g["name"] for g in muse.call("list_goals")] == ["Reach 180"]
    muse.call("delete_goal", goal_id=goal["id"])
    assert muse.call("list_goals") == []
    before = muse.call("get_overview")["nutrition_target"]
    after = muse.call("update_nutrition_target", protein_g=190)
    assert after == {**before, "protein_g": 190}


def test_settings(client, account, muse):
    muse.call("log_body_measurement", weight=220.46)
    changed = muse.call("update_settings", weight_unit="kg", checkin_weekday="sunday", primary_goal="lose_fat")
    assert (changed["weight_unit"], changed["length_unit"], changed["checkin_weekday"]) == ("kg", "in", "sunday")
    assert client.get("/api/profile", headers=account[0]).json()["checkin_weekday"] == 6
    assert muse.call("get_overview")["latest_measurement"]["weight"] == pytest.approx(100, abs=0.01)
    assert "Unknown time zone" in muse.call("update_settings", timezone="Mars/Base")


def test_custom_exercise(client, account, muse, today):
    made = muse.call("create_exercise", name="Sled  Push", type="strength", primary_muscles=["quadriceps"])
    assert made["name"] == "Sled Push"
    assert "already in the library" in muse.call("create_exercise", name="sled push", type="strength")
    plan = [{"exercise": "Sled Push", "sets": [{"reps": 10}]}]
    assert muse.call("create_scheduled_workout", day=str(today), name="A", exercises=plan)["status"] == "scheduled"
    assert client.delete(f"/api/exercises/{made['id']}", headers=account[0]).status_code == 200
    assert "Closest matches" in muse.call("log_workout", name="A", exercises=[{"exercise": str(made["id"]), "sets": [{"reps": 1}]}])
    assert "deleted an exercise" in muse.call("create_exercise", name="Sled Push", type="strength")


def test_one_account_cannot_change_another(client, muse):
    workout = muse.call("log_workout", name="A", exercises=SETS)
    meal = muse.call("log_meal", name="Eggs", calories=200, meal="lunch")["entries"][0]
    body = muse.call("log_body_measurement", weight=180)
    goal = muse.call("create_goal", type="custom", name="G")
    _, key = register(client, "other@example.com")
    other = Muse(client, key["key"])
    for tool, args in [
        ("update_workout", {"workout_id": workout["id"], "name": "X"}),
        ("delete_workout", {"workout_id": workout["id"]}),
        ("update_meal", {"entry_id": meal["id"], "calories": 1}),
        ("delete_meal", {"entry_id": meal["id"]}),
        ("update_measurement", {"measurement_id": body["id"], "weight": 1}),
        ("delete_measurement", {"measurement_id": body["id"]}),
        ("update_goal", {"goal_id": goal["id"], "name": "X"}),
        ("delete_goal", {"goal_id": goal["id"]}),
    ]:
        assert "not found" in other.call(tool, **args), tool
    assert len(muse.call("list_workouts")) == 1 and len(muse.call("list_goals")) == 1
