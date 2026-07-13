import secrets

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

from . import db

router = APIRouter()

SESSION_COOKIE = "session"
SESSIONS: dict[str, int] = {}


class LoginRequest(BaseModel):
    username: str
    password: str


def current_user(request: Request) -> int:
    token = request.cookies.get(SESSION_COOKIE)
    user_id = SESSIONS.get(token) if token else None
    if user_id is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user_id


@router.post("/login")
def login(body: LoginRequest, response: Response) -> dict:
    user = db.find_user(body.username)
    if user is None or user["password_hash"] != db.hash_password(body.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = secrets.token_hex(32)
    SESSIONS[token] = user["id"]
    response.set_cookie(SESSION_COOKIE, token, httponly=True, samesite="lax")
    return {"username": user["username"]}


@router.post("/logout")
def logout(request: Request, response: Response) -> dict:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        SESSIONS.pop(token, None)
    response.delete_cookie(SESSION_COOKIE)
    return {"ok": True}


@router.get("/me")
def me(user_id: int = Depends(current_user)) -> dict:
    return {"username": db.get_username(user_id)}
