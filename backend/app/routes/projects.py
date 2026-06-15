from __future__ import annotations

import asyncio
import shutil
import uuid
from pathlib import Path

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.models.project import (
    BackgroundAudio,
    CutSegment,
    Project,
    SilenceSettings,
    Subtitle,
    active_video_path,
    create_project,
    list_projects,
    load_project,
    project_dir,
    save_project,
    source_video_path,
)
from app.services.export import export_project
from app.services.jobs import create_job, update_job
from app.services.silence import (
    apply_manual_cuts,
    get_video_duration_ms,
    remove_silences_from_audio,
    remove_silences_from_transcript,
)
from app.services.transcribe import transcribe_video
from app.services.audio import validate_audio_file

router = APIRouter(prefix="/projects", tags=["projects"])


class SubtitlesUpdate(BaseModel):
    subtitles: list[Subtitle]


class SilenceRequest(BaseModel):
    thresholdDb: float = -35
    minDurationMs: int = 400
    minGapMs: int = 300
    mode: str = "transcript"  # transcript | audio


class CutSegmentsUpdate(BaseModel):
    segments: list[CutSegment]


class SubtitleStyleUpdate(BaseModel):
    style: str


class BackgroundAudioUpdate(BaseModel):
    volume: float | None = None
    loop: bool | None = None


class OriginalVolumeUpdate(BaseModel):
    volume: float


@router.get("", response_model=list[Project])
def get_projects():
    return list_projects()


@router.post("", response_model=Project)
def post_project():
    return create_project()


@router.get("/{project_id}", response_model=Project)
def get_project(project_id: str):
    try:
        return load_project(project_id)
    except FileNotFoundError:
        raise HTTPException(status_code=404, detail="Proyecto no encontrado")


@router.post("/{project_id}/upload", response_model=Project)
async def upload_video(project_id: str, file: UploadFile = File(...)):
    project = load_project(project_id)
    directory = project_dir(project_id)

    ext = Path(file.filename or "video.mp4").suffix or ".mp4"
    filename = f"source{ext}"
    dest = directory / filename

    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    project.sourceVideo = filename
    project.editedVideo = None
    project.cutSegments = []
    project.subtitles = []
    project.durationMs = get_video_duration_ms(dest)
    project.sourceDurationMs = project.durationMs
    save_project(project)
    return project


@router.get("/{project_id}/video")
def get_video(project_id: str):
    project = load_project(project_id)
    video_path = active_video_path(project)
    if not video_path:
        raise HTTPException(status_code=404, detail="Video no encontrado")
    return FileResponse(
        video_path,
        media_type="video/mp4",
        headers={
            "Accept-Ranges": "bytes",
            "Access-Control-Allow-Origin": "*",
        },
    )


@router.get("/{project_id}/background-audio")
def get_background_audio(project_id: str):
    project = load_project(project_id)
    if not project.backgroundAudio.file:
        raise HTTPException(status_code=404, detail="Sin audio de fondo")
    path = project_dir(project_id) / project.backgroundAudio.file
    if not path.exists():
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    return FileResponse(path)


@router.get("/{project_id}/export-file")
def get_export_file(project_id: str):
    project = load_project(project_id)
    if not project.exportPath:
        raise HTTPException(status_code=404, detail="Export no disponible")
    path = project_dir(project_id) / project.exportPath
    if not path.exists():
        raise HTTPException(status_code=404, detail="Archivo no encontrado")
    return FileResponse(path, media_type="video/mp4", filename="reels-final.mp4")


@router.put("/{project_id}/subtitles", response_model=Project)
def update_subtitles(project_id: str, body: SubtitlesUpdate):
    from app.services.subtitles import sync_all_subtitles

    project = load_project(project_id)
    project.subtitles = sync_all_subtitles(body.subtitles)
    save_project(project)
    return project


@router.post("/{project_id}/remove-silence", response_model=Project)
def post_remove_silence(project_id: str, body: SilenceRequest):
    project = load_project(project_id)
    video_path = active_video_path(project)
    if not video_path:
        raise HTTPException(status_code=400, detail="Sube un video primero")

    output = project_dir(project_id) / "edited.mp4"

    if body.mode == "transcript":
        if not project.subtitles:
            raise HTTPException(
                status_code=400,
                detail="Transcribe primero para detectar pausas por subtítulos",
            )
        result = remove_silences_from_transcript(
            video_path,
            output,
            project.subtitles,
            min_gap_ms=body.minGapMs,
        )
    else:
        result = remove_silences_from_audio(
            video_path,
            output,
            body.thresholdDb,
            body.minDurationMs,
            project.subtitles,
        )

    project.editedVideo = "edited.mp4"
    project.subtitles = result.get("subtitles", project.subtitles)
    project.silence = SilenceSettings(
        thresholdDb=body.thresholdDb,
        minDurationMs=body.minDurationMs,
        minGapMs=body.minGapMs,
        mode=body.mode,
        applied=True,
        segments=result["segments"],
    )
    project.durationMs = result["durationAfterMs"]
    project.cutSegments = [
        CutSegment(startMs=int(s["startSec"] * 1000), endMs=int(s["endSec"] * 1000))
        for s in result["segments"]
    ]
    save_project(project)
    return project


@router.put("/{project_id}/cut-segments", response_model=Project)
def put_cut_segments(project_id: str, body: CutSegmentsUpdate):
    project = load_project(project_id)
    project.cutSegments = body.segments
    save_project(project)
    return project


@router.post("/{project_id}/apply-cuts", response_model=Project)
def post_apply_cuts(project_id: str):
    project = load_project(project_id)
    if not project.cutSegments:
        raise HTTPException(status_code=400, detail="Define segmentos para recortar")

    # Timeline works in source time — always cut from original upload when available
    video_path = source_video_path(project) or active_video_path(project)
    if not video_path:
        raise HTTPException(status_code=400, detail="Sube un video primero")

    output = project_dir(project_id) / "edited.mp4"
    segments_ms = [(s.startMs, s.endMs) for s in project.cutSegments]
    result = apply_manual_cuts(
        video_path,
        output,
        segments_ms,
        project.subtitles,
    )

    project.editedVideo = "edited.mp4"
    project.subtitles = result.get("subtitles", project.subtitles)
    project.silence.applied = True
    project.silence.segments = result["segments"]
    project.durationMs = result["durationAfterMs"]
    save_project(project)
    return project


@router.patch("/{project_id}/subtitle-style", response_model=Project)
def patch_subtitle_style(project_id: str, body: SubtitleStyleUpdate):
    project = load_project(project_id)
    allowed = {"classic", "word-pop", "karaoke", "bounce", "minimal", "neon"}
    if body.style not in allowed:
        raise HTTPException(status_code=400, detail="Estilo no válido")
    project.subtitleStyle = body.style  # type: ignore[assignment]
    save_project(project)
    return project


@router.post("/{project_id}/process")
async def process_project(project_id: str, body: SilenceRequest = SilenceRequest()):
    """Transcribe + remove transcript gaps automatically."""
    project = load_project(project_id)
    if not active_video_path(project):
        raise HTTPException(status_code=400, detail="Sube un video primero")

    job = create_job("process")

    async def run() -> None:
        try:
            update_job(job.id, status="running", progress=8, message="Transcribiendo audio...")
            project_local = load_project(project_id)
            video_path = active_video_path(project_local)
            if not video_path:
                raise ValueError("Video no encontrado")

            subtitles = await asyncio.to_thread(transcribe_video, video_path)
            project_local.subtitles = subtitles
            save_project(project_local)

            update_job(job.id, progress=32, message="Mejorando subtítulos con IA...")
            from app.services.subtitle_ai import improve_subtitles

            subtitles = await asyncio.to_thread(improve_subtitles, subtitles)
            project_local = load_project(project_id)
            project_local.subtitles = subtitles
            save_project(project_local)

            update_job(job.id, progress=52, message="Recortando pausas automáticamente...")
            output = project_dir(project_id) / "edited.mp4"
            cut_source = source_video_path(project_local) or video_path
            result = await asyncio.to_thread(
                remove_silences_from_transcript,
                cut_source,
                output,
                subtitles,
                body.minGapMs,
            )

            project_local = load_project(project_id)
            project_local.editedVideo = "edited.mp4"
            project_local.subtitles = result.get("subtitles", subtitles)
            project_local.silence = SilenceSettings(
                thresholdDb=body.thresholdDb,
                minDurationMs=body.minDurationMs,
                minGapMs=body.minGapMs,
                mode="transcript",
                applied=True,
                segments=result["segments"],
            )
            project_local.durationMs = result["durationAfterMs"]
            project_local.cutSegments = [
                CutSegment(
                    startMs=int(s["startSec"] * 1000),
                    endMs=int(s["endSec"] * 1000),
                )
                for s in result["segments"]
            ]
            save_project(project_local)

            update_job(
                job.id,
                status="completed",
                progress=100,
                message="Video listo",
                result={
                    "subtitlesCount": len(project_local.subtitles),
                    "durationMs": project_local.durationMs,
                },
            )
        except Exception as exc:
            update_job(job.id, status="failed", message=str(exc))

    asyncio.create_task(run())
    return {"jobId": job.id}


@router.post("/{project_id}/transcribe", response_model=Project)
def post_transcribe(project_id: str):
    project = load_project(project_id)
    video_path = active_video_path(project)
    if not video_path:
        raise HTTPException(status_code=400, detail="Sube un video primero")

    project.subtitles = transcribe_video(video_path)
    save_project(project)
    return project


@router.post("/{project_id}/background-audio", response_model=Project)
async def upload_background_audio(project_id: str, file: UploadFile = File(...)):
    project = load_project(project_id)
    directory = project_dir(project_id)

    ext = Path(file.filename or "audio.mp3").suffix or ".mp3"
    filename = f"bg{ext}"
    dest = directory / filename

    with dest.open("wb") as f:
        shutil.copyfileobj(file.file, f)

    info = validate_audio_file(dest)
    project.backgroundAudio.file = filename
    project.backgroundAudio.loop = info["durationMs"] < project.durationMs
    save_project(project)
    return project


@router.patch("/{project_id}/background-audio", response_model=Project)
def patch_background_audio(project_id: str, body: BackgroundAudioUpdate):
    project = load_project(project_id)
    if body.volume is not None:
        project.backgroundAudio.volume = body.volume
    if body.loop is not None:
        project.backgroundAudio.loop = body.loop
    save_project(project)
    return project


@router.patch("/{project_id}/original-audio-volume", response_model=Project)
def patch_original_volume(project_id: str, body: OriginalVolumeUpdate):
    project = load_project(project_id)
    project.originalAudioVolume = body.volume
    save_project(project)
    return project


@router.post("/{project_id}/export")
async def post_export(project_id: str):
    project = load_project(project_id)
    if not active_video_path(project):
        raise HTTPException(status_code=400, detail="Sube un video primero")

    job = create_job("export")

    async def run():
        try:
            update_job(job.id, status="running", progress=1, message="Preparando export...")
            await export_project(load_project(project_id), job.id)
        except Exception as exc:
            update_job(job.id, status="failed", message=str(exc))

    asyncio.create_task(run())
    return {"jobId": job.id}
