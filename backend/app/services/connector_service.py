"""Keys for outside assistants, and the date rules their entries follow."""

import hashlib
import secrets
from datetime import date, datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.lib.time import as_utc, utcnow
from app.models.connector import ConnectorKey
from app.models.user import User
from app.services.units_service import get_or_create_profile

KEY_PREFIX = "ftk_"


def _hash(key: str) -> str:
    # Keys are 256 random bits, so a fast hash is enough. Passwords use bcrypt.
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def serialize_key(row: ConnectorKey) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "hint": row.hint,
        "created_at": as_utc(row.created_at),
        "last_used_at": as_utc(row.last_used_at) if row.last_used_at else None,
    }


def list_keys(db: Session, user: User) -> list[dict]:
    rows = db.scalars(
        select(ConnectorKey).where(ConnectorKey.user_id == user.id).order_by(ConnectorKey.id.desc())
    ).all()
    return [serialize_key(row) for row in rows]


def create_key(db: Session, user: User, name: str, timezone_name: str | None = None) -> dict:
    """The full key is in this response only."""
    if timezone_name:
        if not _zone(timezone_name):
            raise HTTPException(400, "Unknown time zone")
        get_or_create_profile(db, user).timezone = timezone_name
    key = KEY_PREFIX + secrets.token_urlsafe(32)
    row = ConnectorKey(user_id=user.id, name=name.strip(), key_hash=_hash(key), hint=key[-4:])
    db.add(row)
    db.commit()
    db.refresh(row)
    return {**serialize_key(row), "key": key}


def delete_key(db: Session, user: User, key_id: int) -> None:
    row = db.get(ConnectorKey, key_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "Key not found")
    db.delete(row)
    db.commit()


def user_id_for_key(db: Session, key: str) -> int | None:
    if not key.startswith(KEY_PREFIX):
        return None
    row = db.scalars(select(ConnectorKey).where(ConnectorKey.key_hash == _hash(key))).first()
    if not row:
        return None
    now = utcnow()
    if not row.last_used_at or now - as_utc(row.last_used_at) > timedelta(minutes=1):
        row.last_used_at = now
        db.commit()
    return row.user_id


def _zone(name: str | None) -> tzinfo | None:
    if not name:
        return None
    try:
        return ZoneInfo(name)
    except (KeyError, ValueError, OSError):
        return None


def user_zone(db: Session, user: User) -> tzinfo:
    """The user's time zone, or the server's when it is not known."""
    return _zone(get_or_create_profile(db, user).timezone) or datetime.now().astimezone().tzinfo or timezone.utc


def user_today(db: Session, user: User) -> date:
    return datetime.now(user_zone(db, user)).date()
