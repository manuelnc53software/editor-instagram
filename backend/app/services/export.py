from __future__ import annotations

import asyncio
import json
from pathlib import Path

import httpx

from app.config import settings
from app.models.project import Project, active_video_path, project_dir, save_project
from app.services.audio import postprocess_for_instagram
from app.services.jobs import update_job


from app.services.subtitles import sync_all_subtitles


def _project_video_url(project_id: str) -> str:
    return f"{settings.api_base_url}/projects/{project_id}/video"


def _project_background_audio_url(project_id: str) -> str:
    return f"{settings.api_base_url}/projects/{project_id}/background-audio"


async def export_project(project: Project, job_id: str) -> Project:
    video_path = active_video_path(project)
    if not video_path:
        raise ValueError("No video available for export")

    directory = project_dir(project.id)
    export_dir = directory / "export"
    export_dir.mkdir(exist_ok=True)
    raw_output = export_dir / "raw.mp4"
    final_output = export_dir / "final.mp4"

    bg_path: str | None = None
    if project.backgroundAudio.file:
        bg_file = directory / project.backgroundAudio.file
        if bg_file.exists():
            bg_path = _project_background_audio_url(project.id)

    synced_subtitles = sync_all_subtitles(project.subtitles)

    payload = {
        "jobId": job_id,
        "outputPath": str(raw_output),
        "inputProps": {
            "videoSrc": _project_video_url(project.id),
            "subtitles": [s.model_dump() for s in synced_subtitles],
            "backgroundAudioSrc": bg_path,
            "backgroundAudioVolume": project.backgroundAudio.volume,
            "backgroundAudioLoop": project.backgroundAudio.loop,
            "originalAudioVolume": project.originalAudioVolume,
            "width": project.format.width,
            "height": project.format.height,
            "fps": project.format.fps,
            "durationMs": project.durationMs,
            "subtitleStyle": project.subtitleStyle,
        },
    }

    update_job(job_id, status="running", progress=5, message="Iniciando render...")

    async with httpx.AsyncClient(timeout=600.0) as client:
        async with client.stream(
            "POST",
            f"{settings.renderer_url}/render",
            json=payload,
            timeout=600.0,
        ) as response:
            response.raise_for_status()
            async for line in response.aiter_lines():
                if not line.startswith("data:"):
                    continue
                data = json.loads(line[5:].strip())
                progress = data.get("progress", 0)
                message = data.get("message", "Renderizando...")
                update_job(job_id, progress=progress, message=message)
                if data.get("status") == "failed":
                    raise RuntimeError(data.get("error", "Render failed"))

    update_job(job_id, progress=95, message="Optimizando para Instagram...")
    await asyncio.to_thread(postprocess_for_instagram, raw_output, final_output)

    project.exportPath = str(final_output.relative_to(directory))
    save_project(project)

    update_job(
        job_id,
        status="completed",
        progress=100,
        message="Exportación completada",
        result={"exportPath": project.exportPath},
    )
    return project
