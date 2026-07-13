from fastapi import APIRouter, Depends

from . import db
from .auth import current_user
from .models import BoardData

router = APIRouter()


@router.get("/board")
def get_board(user_id: int = Depends(current_user)) -> dict:
    return db.get_board(user_id)


@router.put("/board")
def put_board(board: BoardData, user_id: int = Depends(current_user)) -> dict:
    db.save_board(user_id, board.model_dump())
    return {"ok": True}
