import json
import os

from fastapi import APIRouter, Depends, HTTPException
from openai import OpenAI

from . import db
from .auth import current_user
from .models import AiChatResult, ChatRequest

router = APIRouter()

MODEL = "openai/gpt-oss-120b"
OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1"

SYSTEM_PROMPT = """\
You are the assistant inside a Kanban project management app. The user's board is
given below as JSON: columns are ordered lists of card ids, and cards is a map of
card id to card. You can create, edit, move, and delete cards when the user asks.

Rules:
- If the user's request changes the board, return the COMPLETE updated board in the
  "board" field, keeping existing ids stable and inventing ids like "card-<short-slug>"
  for new cards. Every id in a column's cardIds must exist in cards, and every card
  must appear in exactly one column.
- If the request does not change the board, set "board" to null.
- Always write a short, friendly summary of what you did (or your answer) in "reply".

Current board JSON:
"""


def get_client() -> OpenAI:
    api_key = os.environ.get("OPENROUTER_API_KEY")
    if not api_key:
        raise HTTPException(
            status_code=503,
            detail="OPENROUTER_API_KEY is not configured. Add it to .env in the project root.",
        )
    return OpenAI(base_url=OPENROUTER_BASE_URL, api_key=api_key)


@router.get("/ai/health")
def ai_health() -> dict:
    client = get_client()
    try:
        completion = client.chat.completions.create(
            model=MODEL,
            messages=[
                {"role": "user", "content": "What is 2+2? Reply with only the number."}
            ],
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI request failed: {exc}")
    return {"ok": True, "answer": (completion.choices[0].message.content or "").strip()}


@router.post("/chat")
def chat(body: ChatRequest, user_id: int = Depends(current_user)) -> dict:
    client = get_client()
    board = db.get_board(user_id)
    messages = [{"role": "system", "content": SYSTEM_PROMPT + json.dumps(board)}]
    messages.extend(turn.model_dump() for turn in body.history)
    messages.append({"role": "user", "content": body.message})

    try:
        completion = client.chat.completions.parse(
            model=MODEL,
            messages=messages,
            response_format=AiChatResult,
        )
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"AI request failed: {exc}")

    result = completion.choices[0].message.parsed
    if result is None:
        raise HTTPException(status_code=502, detail="AI returned an unparseable response")

    if result.board is not None:
        db.save_board(user_id, result.board.model_dump())

    return {
        "reply": result.reply,
        "board": result.board.model_dump() if result.board is not None else None,
    }
