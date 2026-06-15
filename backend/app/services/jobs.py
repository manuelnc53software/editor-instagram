from __future__ import annotations

import asyncio
import json
import uuid
from typing import Any, AsyncGenerator

from app.models.project import JobStatus

_jobs: dict[str, JobStatus] = {}
_subscribers: dict[str, list[asyncio.Queue[str]]] = {}


def create_job(job_type: str) -> JobStatus:
    job = JobStatus(id=str(uuid.uuid4()), type=job_type, status="pending")
    _jobs[job.id] = job
    _subscribers[job.id] = []
    return job


def get_job(job_id: str) -> JobStatus | None:
    return _jobs.get(job_id)


def update_job(
    job_id: str,
    *,
    status: str | None = None,
    progress: float | None = None,
    message: str | None = None,
    result: dict[str, Any] | None = None,
) -> JobStatus:
    job = _jobs[job_id]
    if status is not None:
        job.status = status
    if progress is not None:
        job.progress = progress
    if message is not None:
        job.message = message
    if result is not None:
        job.result = result
    _notify(job_id, job)
    return job


def _notify(job_id: str, job: JobStatus) -> None:
    payload = job.model_dump_json()
    for queue in _subscribers.get(job_id, []):
        try:
            queue.put_nowait(payload)
        except asyncio.QueueFull:
            pass


async def subscribe(job_id: str) -> AsyncGenerator[str, None]:
    queue: asyncio.Queue[str] = asyncio.Queue(maxsize=100)
    _subscribers.setdefault(job_id, []).append(queue)
    job = _jobs.get(job_id)
    if job:
        yield f"data: {job.model_dump_json()}\n\n"
    try:
        while True:
            data = await queue.get()
            yield f"data: {data}\n\n"
            parsed = json.loads(data)
            if parsed.get("status") in ("completed", "failed"):
                break
    finally:
        _subscribers.get(job_id, []).remove(queue)
