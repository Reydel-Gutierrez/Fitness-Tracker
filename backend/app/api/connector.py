from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.lib.security import get_current_user
from app.models.user import User
from app.services.connector_service import create_key, delete_key, list_keys

router = APIRouter(prefix="/api/connector-keys", tags=["connector"])


class ConnectorKeyIn(BaseModel):
    name: str = Field(default="Muse", min_length=1, max_length=100, pattern=r"\S")
    timezone: str | None = Field(default=None, max_length=64)


@router.get("")
def get_keys(db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> list[dict]:
    return list_keys(db, user)


@router.post("")
def add_key(payload: ConnectorKeyIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    return create_key(db, user, payload.name, payload.timezone)


@router.delete("/{key_id}")
def remove_key(key_id: int, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> dict:
    delete_key(db, user, key_id)
    return {"ok": True}
