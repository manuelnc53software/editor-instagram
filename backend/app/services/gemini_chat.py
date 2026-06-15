from __future__ import annotations

import json
import re
import uuid
from typing import Any

import google.generativeai as genai

from app.config import settings
from app.models.project import (
    ChatMessage,
    Project,
    Subtitle,
    active_video_path,
    load_project,
    project_dir,
    save_project,
    source_video_path,
)
from app.services.silence import (
    apply_manual_cuts,
    get_video_duration_ms,
    remove_silences_from_audio,
    remove_silences_from_transcript,
)
from app.services.transcribe import transcribe_video

SYSTEM_PROMPT = """Eres un asistente de edición de video para Instagram Reels.
Responde SIEMPRE en español con un JSON válido (sin markdown) con esta estructura:
{
  "reply": "mensaje natural para el usuario",
  "actions": [
    { "type": "remove_silence", "mode": "transcript", "minGapMs": 300 },
    { "type": "set_subtitle_style", "style": "word-pop" },
    { "type": "transcribe" },
    { "type": "update_subtitle", "id": "uuid", "text": "nuevo texto", "startMs": 1000, "endMs": 2000 },
    { "type": "add_subtitle", "text": "texto", "startMs": 1000, "endMs": 2000 },
    { "type": "delete_subtitle", "id": "uuid" },
    { "type": "set_background_audio", "volume": 0.3, "loop": true },
    { "type": "set_original_audio_volume", "volume": 0.8 },
    { "type": "trim_video", "startMs": 0, "endMs": 5000 }
  ]
}

Reglas:
- Solo usa acciones necesarias para cumplir la petición del usuario.
- Si no hay acciones, devuelve "actions": [].
- Para editar subtítulos usa los IDs del proyecto.
- thresholdDb típico: -30 a -40. minDurationMs típico: 300-600.
"""


def _parse_response(text: str) -> dict[str, Any]:
    cleaned = text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\n?", "", cleaned)
        cleaned = re.sub(r"\n?```$", "", cleaned)
    return json.loads(cleaned)


def _execute_action(project: Project, action: dict[str, Any]) -> str:
    action_type = action.get("type")

    if action_type == "remove_silence":
        video_path = active_video_path(project)
        if not video_path:
            return "No hay video para procesar"
        output = project_dir(project.id) / "edited.mp4"
        mode = action.get("mode", "transcript")
        if mode == "transcript" and project.subtitles:
            result = remove_silences_from_transcript(
                video_path,
                output,
                project.subtitles,
                min_gap_ms=int(action.get("minGapMs", project.silence.minGapMs)),
            )
        else:
            result = remove_silences_from_audio(
                video_path,
                output,
                action.get("thresholdDb", project.silence.thresholdDb),
                action.get("minDurationMs", project.silence.minDurationMs),
                project.subtitles,
            )
        project.editedVideo = "edited.mp4"
        project.subtitles = result.get("subtitles", project.subtitles)
        project.silence.applied = True
        project.silence.segments = result["segments"]
        project.silence.mode = mode
        project.durationMs = result["durationAfterMs"]
        save_project(project)
        before = result["durationBeforeMs"]
        after = result["durationAfterMs"]
        return f"Pausas eliminadas ({before - after}ms recortados)"

    if action_type == "transcribe":
        video_path = active_video_path(project)
        if not video_path:
            return "No hay video para transcribir"
        project.subtitles = transcribe_video(video_path)
        save_project(project)
        return f"Transcripción completada ({len(project.subtitles)} subtítulos)"

    if action_type == "update_subtitle":
        sub_id = action.get("id")
        for sub in project.subtitles:
            if sub.id == sub_id:
                if "text" in action:
                    sub.text = action["text"]
                if "startMs" in action:
                    sub.startMs = int(action["startMs"])
                if "endMs" in action:
                    sub.endMs = int(action["endMs"])
                save_project(project)
                return f"Subtítulo {sub_id} actualizado"
        return f"Subtítulo {sub_id} no encontrado"

    if action_type == "add_subtitle":
        sub = Subtitle(
            id=str(uuid.uuid4()),
            startMs=int(action.get("startMs", 0)),
            endMs=int(action.get("endMs", 1000)),
            text=action.get("text", ""),
        )
        project.subtitles.append(sub)
        project.subtitles.sort(key=lambda s: s.startMs)
        save_project(project)
        return "Subtítulo agregado"

    if action_type == "delete_subtitle":
        sub_id = action.get("id")
        before = len(project.subtitles)
        project.subtitles = [s for s in project.subtitles if s.id != sub_id]
        save_project(project)
        if len(project.subtitles) < before:
            return f"Subtítulo {sub_id} eliminado"
        return f"Subtítulo {sub_id} no encontrado"

    if action_type == "set_background_audio":
        if "volume" in action:
            project.backgroundAudio.volume = float(action["volume"])
        if "loop" in action:
            project.backgroundAudio.loop = bool(action["loop"])
        save_project(project)
        return "Audio de fondo actualizado"

    if action_type == "set_original_audio_volume":
        project.originalAudioVolume = float(action.get("volume", 1.0))
        save_project(project)
        return "Volumen del audio original actualizado"

    if action_type == "set_subtitle_style":
        style = action.get("style", "word-pop")
        allowed = {"classic", "word-pop", "karaoke", "bounce", "minimal", "neon"}
        if style in allowed:
            project.subtitleStyle = style  # type: ignore[assignment]
            save_project(project)
            return f"Estilo de subtítulo: {style}"
        return "Estilo no válido"

    if action_type == "trim_video":
        video_path = source_video_path(project) or active_video_path(project)
        if not video_path:
            return "No hay video para recortar"
        start_ms = int(action.get("startMs", 0))
        end_ms = int(action.get("endMs", project.durationMs))
        start_sec = start_ms / 1000
        end_sec = end_ms / 1000
        output = project_dir(project.id) / "edited.mp4"
        import subprocess

        subprocess.run(
            [
                "ffmpeg",
                "-y",
                "-i",
                str(video_path),
                "-ss",
                str(start_sec),
                "-to",
                str(end_sec),
                "-c",
                "copy",
                str(output),
            ],
            capture_output=True,
            check=True,
        )
        project.editedVideo = "edited.mp4"
        project.durationMs = get_video_duration_ms(output)
        save_project(project)
        return f"Video recortado ({start_ms}ms - {end_ms}ms)"

    return f"Acción desconocida: {action_type}"


async def chat_with_gemini(project_id: str, user_message: str) -> tuple[Project, ChatMessage]:
    if not settings.gemini_api_key:
        raise ValueError("GEMINI_API_KEY no configurada")

    project = load_project(project_id)
    genai.configure(api_key=settings.gemini_api_key)
    model = genai.GenerativeModel("gemini-2.0-flash")

    context = {
        "subtitles": [s.model_dump() for s in project.subtitles],
        "silence": project.silence.model_dump(),
        "backgroundAudio": project.backgroundAudio.model_dump(),
        "originalAudioVolume": project.originalAudioVolume,
        "durationMs": project.durationMs,
        "hasVideo": active_video_path(project) is not None,
    }

    prompt = (
        f"{SYSTEM_PROMPT}\n\n"
        f"Estado del proyecto:\n{json.dumps(context, ensure_ascii=False, indent=2)}\n\n"
        f"Historial reciente:\n"
        f"{json.dumps([m.model_dump() for m in project.chatHistory[-6:]], ensure_ascii=False)}\n\n"
        f"Usuario: {user_message}"
    )

    response = model.generate_content(prompt)
    parsed = _parse_response(response.text)

    executed: list[str] = []
    for action in parsed.get("actions", []):
        project = load_project(project_id)
        executed.append(_execute_action(project, action))

    project = load_project(project_id)
    assistant_msg = ChatMessage(
        role="assistant",
        content=parsed.get("reply", "Listo."),
        actions=executed,
    )
    project.chatHistory.append(ChatMessage(role="user", content=user_message))
    project.chatHistory.append(assistant_msg)
    save_project(project)

    return project, assistant_msg
