import { useCallback, useEffect, useRef, useState } from "react";
import { PlayerRef } from "@remotion/player";
import { api, CutSegment, formatDuration, msToTime, Project } from "../api/client";

interface Props {
  project: Project;
  playerRef: React.RefObject<PlayerRef>;
  onUpdate: (project: Project) => void;
}

function buildGaps(segments: CutSegment[], totalMs: number): CutSegment[] {
  const sorted = [...segments].sort((a, b) => a.startMs - b.startMs);
  const gaps: CutSegment[] = [];
  let cursor = 0;
  for (const seg of sorted) {
    if (seg.startMs > cursor + 50) {
      gaps.push({ startMs: cursor, endMs: seg.startMs });
    }
    cursor = Math.max(cursor, seg.endMs);
  }
  if (cursor < totalMs - 50) {
    gaps.push({ startMs: cursor, endMs: totalMs });
  }
  return gaps;
}

function segmentsFromSilence(project: Project): CutSegment[] {
  return project.silence.segments.map((s) => ({
    startMs: Math.round(s.startSec * 1000),
    endMs: Math.round(s.endSec * 1000),
  }));
}

function isFullSpan(segments: CutSegment[], totalMs: number): boolean {
  if (segments.length !== 1) return false;
  const seg = segments[0];
  return seg.startMs <= 50 && seg.endMs >= totalMs - 50;
}

export function Timeline({ project, playerRef, onUpdate }: Props) {
  const totalMs = project.sourceDurationMs || project.durationMs || 1;
  const trackRef = useRef<HTMLDivElement>(null);
  const [segments, setSegments] = useState<CutSegment[]>([]);
  const [playheadMs, setPlayheadMs] = useState(0);
  const [dragging, setDragging] = useState<
    | { type: "playhead" }
    | { type: "edge"; index: number; edge: "start" | "end" }
    | null
  >(null);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    const silenceSegs = segmentsFromSilence(project);

    if (project.silence.applied && silenceSegs.length > 0) {
      setSegments(silenceSegs);
    } else if (project.cutSegments.length > 0 && !isFullSpan(project.cutSegments, totalMs)) {
      setSegments(project.cutSegments);
    } else if (silenceSegs.length > 0) {
      setSegments(silenceSegs);
    } else {
      setSegments([{ startMs: 0, endMs: totalMs }]);
    }
  }, [
    project.id,
    totalMs,
    project.cutSegments,
    project.silence.segments,
    project.silence.applied,
  ]);

  // Sync playhead from player
  useEffect(() => {
    const id = window.setInterval(() => {
      const frame = playerRef.current?.getCurrentFrame() ?? 0;
      setPlayheadMs(Math.floor((frame / 30) * 1000));
    }, 100);
    return () => window.clearInterval(id);
  }, [playerRef]);

  const pxToMs = useCallback(
    (clientX: number) => {
      if (!trackRef.current) return 0;
      const rect = trackRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return Math.round(ratio * totalMs);
    },
    [totalMs]
  );

  const seekTo = (ms: number) => {
    playerRef.current?.seekTo(Math.floor((ms / 1000) * 30));
    setPlayheadMs(ms);
  };

  const handleTrackClick = (e: React.MouseEvent) => {
    if (dragging) return;
    seekTo(pxToMs(e.clientX));
  };

  useEffect(() => {
    if (!dragging) return;

    const onMove = (e: MouseEvent) => {
      const ms = pxToMs(e.clientX);
      if (dragging.type === "playhead") {
        seekTo(ms);
        return;
      }
      setSegments((prev) =>
        prev.map((seg, i) => {
          if (i !== dragging.index) return seg;
          if (dragging.edge === "start") {
            return { ...seg, startMs: Math.max(0, Math.min(ms, seg.endMs - 150)) };
          }
          return { ...seg, endMs: Math.min(totalMs, Math.max(ms, seg.startMs + 150)) };
        })
      );
    };

    const onUp = () => setDragging(null);
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [dragging, pxToMs, totalMs, playerRef]);

  const splitAtPlayhead = () => {
    const ms = playheadMs;
    const idx = segments.findIndex((s) => ms > s.startMs + 150 && ms < s.endMs - 150);
    if (idx === -1) return;
    const seg = segments[idx];
    const next = [
      ...segments.slice(0, idx),
      { startMs: seg.startMs, endMs: ms },
      { startMs: ms, endMs: seg.endMs },
      ...segments.slice(idx + 1),
    ];
    setSegments(next);
  };

  const deleteSegmentAtPlayhead = () => {
    const ms = playheadMs;
    const idx = segments.findIndex((s) => ms >= s.startMs && ms <= s.endMs);
    if (idx === -1 || segments.length <= 1) return;
    setSegments(segments.filter((_, i) => i !== idx));
  };

  const applyCuts = async () => {
    setApplying(true);
    try {
      await api.updateCutSegments(project.id, segments);
      const updated = await api.applyCuts(project.id);
      onUpdate(updated);
    } finally {
      setApplying(false);
    }
  };

  const gaps = buildGaps(segments, totalMs);
  const keptMs = segments.reduce((acc, s) => acc + (s.endMs - s.startMs), 0);

  return (
    <div className="card-profesia select-none p-4">
      {/* Toolbar CapCut-style */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-zinc-200">Timeline</h3>
          <p className="text-[11px] text-zinc-500">
            Original {msToTime(totalMs)} · Conservado {formatDuration(keptMs)} ·{" "}
            {segments.length} clip(s)
          </p>
        </div>
        <div className="flex gap-1">
          <button
            onClick={splitAtPlayhead}
            title="Dividir en playhead (S)"
            className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700"
          >
            ✂️ Dividir
          </button>
          <button
            onClick={deleteSegmentAtPlayhead}
            disabled={segments.length <= 1}
            className="rounded-lg bg-zinc-800 px-3 py-1.5 text-xs hover:bg-zinc-700 disabled:opacity-40"
          >
            🗑 Eliminar clip
          </button>
        <button
          onClick={applyCuts}
          disabled={applying}
          className="rounded-full bg-profesia-orange px-4 py-1.5 text-xs font-bold text-white hover:bg-profesia-orange-600 disabled:opacity-50"
          style={{ boxShadow: "var(--sh-orange)" }}
        >
          {applying ? "Aplicando..." : "Aplicar"}
        </button>
        </div>
      </div>

      {/* Time ruler */}
      <div className="relative mb-1 flex justify-between px-0.5 text-[9px] font-mono text-zinc-600">
        <span>0:00</span>
        <span>{msToTime(totalMs / 4)}</span>
        <span>{msToTime(totalMs / 2)}</span>
        <span>{msToTime((totalMs * 3) / 4)}</span>
        <span>{msToTime(totalMs)}</span>
      </div>

      {/* Main track */}
      <div
        ref={trackRef}
        onClick={handleTrackClick}
        className="relative h-20 cursor-pointer overflow-hidden rounded-xl border border-zinc-700/80 bg-zinc-950"
        style={{
          backgroundImage:
            "repeating-linear-gradient(90deg, transparent, transparent 49px, rgba(255,255,255,0.03) 49px, rgba(255,255,255,0.03) 50px)",
        }}
      >
        {/* Gaps (removed zones) */}
        {gaps.map((gap, i) => {
          const left = (gap.startMs / totalMs) * 100;
          const width = ((gap.endMs - gap.startMs) / totalMs) * 100;
          return (
            <div
              key={`gap-${i}`}
              className="absolute inset-y-0 border-x border-red-900/40"
              style={{
                left: `${left}%`,
                width: `${Math.max(width, 0.1)}%`,
                background:
                  "repeating-linear-gradient(-45deg, rgba(239,68,68,0.08), rgba(239,68,68,0.08) 6px, rgba(0,0,0,0.3) 6px, rgba(0,0,0,0.3) 12px)",
              }}
            />
          );
        })}

        {/* Keep segments */}
        {segments.map((seg, i) => {
          const left = (seg.startMs / totalMs) * 100;
          const width = ((seg.endMs - seg.startMs) / totalMs) * 100;
          return (
            <div
              key={i}
              className="absolute inset-y-1 rounded-md border border-white/25 bg-gradient-to-b from-profesia-navy to-profesia-orange shadow-lg"
              style={{ left: `${left}%`, width: `${Math.max(width, 0.3)}%` }}
            >
              {/* Left handle */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragging({ type: "edge", index: i, edge: "start" });
                }}
                className="absolute -left-1.5 top-0 z-10 flex h-full w-3 cursor-ew-resize items-center justify-center"
              >
                <div className="h-10 w-1 rounded-full bg-white shadow-md" />
              </div>
              {/* Right handle */}
              <div
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDragging({ type: "edge", index: i, edge: "end" });
                }}
                className="absolute -right-1.5 top-0 z-10 flex h-full w-3 cursor-ew-resize items-center justify-center"
              >
                <div className="h-10 w-1 rounded-full bg-white shadow-md" />
              </div>
              <span className="absolute inset-0 flex items-center justify-center text-[10px] font-semibold text-white/90 drop-shadow">
                {formatDuration(seg.endMs - seg.startMs)}
              </span>
            </div>
          );
        })}

        {/* Subtitle markers */}
        {project.subtitles.map((sub) => {
          const left = (sub.startMs / totalMs) * 100;
          const width = ((sub.endMs - sub.startMs) / totalMs) * 100;
          return (
            <div
              key={sub.id}
              className="pointer-events-none absolute bottom-0 h-1.5 rounded-sm bg-sky-400/80"
              style={{ left: `${left}%`, width: `${Math.max(width, 0.15)}%` }}
            />
          );
        })}

        {/* Playhead */}
        <div
          className="absolute inset-y-0 z-20 w-0.5 cursor-ew-resize"
          style={{ left: `${(playheadMs / totalMs) * 100}%` }}
          onMouseDown={(e) => {
            e.stopPropagation();
            setDragging({ type: "playhead" });
          }}
        >
          <div className="absolute -top-1 left-1/2 h-3 w-3 -translate-x-1/2 rotate-45 bg-red-500 shadow" />
          <div className="h-full w-full bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" />
        </div>
      </div>

      <p className="mt-2 text-[10px] text-zinc-500">
        {project.silence.applied ? (
          <>
            Recortes aplicados al subir ·{" "}
            <span className="text-red-400/80">Rojo rayado</span> = pausas eliminadas
          </>
        ) : (
          <>
            Arrastra los bordes blancos para recortar · Clic para mover playhead ·{" "}
            <span className="text-red-400/80">Rojo rayado</span> = se eliminará al aplicar
          </>
        )}
      </p>
    </div>
  );
}
