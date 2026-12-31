from datetime import date, datetime, timedelta, timezone, tzinfo
from zoneinfo import ZoneInfo


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


def zone_named(name: str | None) -> tzinfo | None:
    if not name:
        return None
    try:
        return ZoneInfo(name)
    except (KeyError, ValueError, OSError):
        return None


def profile_zone(profile) -> tzinfo:
    """The user's time zone, or the server's when it is not known."""
    return zone_named(profile.timezone if profile else None) or datetime.now().astimezone().tzinfo or timezone.utc


def profile_today(profile) -> date:
    return datetime.now(profile_zone(profile)).date()


def week_start(day: date) -> date:
    return day - timedelta(days=day.weekday())


def week_end(day: date) -> date:
    return week_start(day) + timedelta(days=6)
