from __future__ import annotations

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from app.models.project import Project
from app.services.gemini_chat import chat_with_gemini

router = APIRouter(prefix="/projects", tags=["chat"])


class ChatRequest(BaseModel):
    message: str


class ChatResponse(BaseModel):
    project: Project
    reply: str
    actions: list[str]


@router.post("/{project_id}/chat", response_model=ChatResponse)
async def post_chat(project_id: str, body: ChatRequest):
    try:
        project, assistant = await chat_with_gemini(project_id, body.message)
        return ChatResponse(
            project=project,
            reply=assistant.content,
            actions=assistant.actions,
        )
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Error de Gemini: {exc}")
