from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.dependencies import get_current_user, get_db
from app.api.limits import per_account
from app.models.user import User
from app.schemas.agent import AgentChatRequest, AgentChatResponse, AgentRunPublic, ToolPublic
from app.services import agent_service
from app.security.rate_limit import ASK

router = APIRouter(prefix="/api/agent", tags=["agent"])


@router.post("/chat", response_model=AgentChatResponse, dependencies=[Depends(per_account(ASK))])
def chat(request: AgentChatRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return agent_service.chat(db, user.id, request)


@router.get("/runs", response_model=list[AgentRunPublic])
def list_runs(limit: int = Query(default=10, ge=1, le=50), user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return agent_service.list_runs(db, user.id, limit)


@router.get("/tools", response_model=list[ToolPublic])
def list_tools(_: User = Depends(get_current_user)):
    return agent_service.list_tools()
