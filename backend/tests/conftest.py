from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
import json
import os
import sys

os.environ["FITNESS_TESTING"] = "1"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.database.base import Base
from app.database.session import get_db
from app.connector import tools
from app.main import app as fastapi_app
from app.models.exercise import Exercise
import app.models  # noqa: F401

ZONE = "Pacific/Kiritimati"  # UTC+14, so its date is usually not the server's date.


@pytest.fixture()
def db():
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = TestingSession()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db):
    def _get_db():
        yield db

    fastapi_app.dependency_overrides[get_db] = _get_db
    with TestClient(fastapi_app) as c:
        yield c
    fastapi_app.dependency_overrides.clear()


class Muse:
    def __init__(self, client, key):
        self.client = client
        self.headers = {"Authorization": f"Bearer {key}", "Accept": "application/json, text/event-stream"}

    def rpc(self, method, params=None):
        body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
        return self.client.post("/mcp", json=body, headers=self.headers)

    def call(self, tool, /, **args):
        res = self.rpc("tools/call", {"name": tool, "arguments": args})
        assert res.status_code == 200, res.text
        result = res.json()["result"]
        text = result["content"][0]["text"] if result["content"] else ""
        if result["isError"]:
            return text
        data = result.get("structuredContent", {})
        return data["result"] if set(data) == {"result"} else data or json.loads(text)


@pytest.fixture()
def account(client, db, monkeypatch):
    monkeypatch.setattr(tools, "session_factory", sessionmaker(bind=db.get_bind(), autoflush=False, expire_on_commit=False))
    for name, kind in [("Barbell Squat", "strength"), ("Front Barbell Squat", "strength"), ("Pullups", "bodyweight"), ("Rowing", "cardio")]:
        db.add(Exercise(name=name, source="seed", source_id=name, exercise_type=kind, primary_muscles=["legs"]))
    db.commit()
    return register(client, "muse@example.com")


def register(client, email):
    res = client.post("/api/auth/register", json={"email": email, "password": "password123", "name": "M"})
    headers = {"Authorization": f"Bearer {res.json()['access_token']}"}
    key = client.post("/api/connector-keys", json={"name": "Muse", "timezone": ZONE}, headers=headers).json()
    return headers, key


@pytest.fixture()
def muse(client, account):
    return Muse(client, account[1]["key"])


@pytest.fixture()
def today():
    return datetime.now(ZoneInfo(ZONE)).date()
