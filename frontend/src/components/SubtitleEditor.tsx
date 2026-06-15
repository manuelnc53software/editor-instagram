import { useEffect, useState } from "react";
import { PlayerRef } from "@remotion/player";
import {
  api,
  formatDuration,
  msToTime,
  Subtitle,
} from "../api/client";
import { syncAllSubtitles } from "../utils/subtitles";
import { SubtitleBulkModal } from "./SubtitleBulkModal";

interface Props {
  projectId: string;
  subtitles: Subtitle[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdate: (subtitles: Subtitle[]) => void;
  playerRef: React.RefObject<PlayerRef>;
}

export function SubtitleEditor({
  projectId,
  subtitles,
  selectedId,
  onSelect,
  onUpdate,
  playerRef,
}: Props) {
  const [draft, setDraft] = useState<Subtitle[]>(subtitles);
  const [modalOpen, setModalOpen] = useState(false);

  useEffect(() => {
    setDraft(subtitles);
  }, [subtitles]);

  const seekTo = (ms: number) => {
    playerRef.current?.seekTo(Math.floor((ms / 1000) * 30));
    onSelect(null);
  };

  const addSubtitle = async () => {
    const last = draft[draft.length - 1];
    const startMs = last ? last.endMs + 200 : 0;
    const sub: Subtitle = {
      id: crypto.randomUUID(),
      startMs,
      endMs: startMs + 2000,
      text: "Nuevo subtítulo",
      words: [],
    };
    const next = syncAllSubtitles([...draft, sub]);
    const project = await api.updateSubtitles(projectId, next);
    onUpdate(project.subtitles);
    onSelect(sub.id);
  };

  const deleteSubtitle = async (id: string) => {
    const next = syncAllSubtitles(draft.filter((s) => s.id !== id));
    const project = await api.updateSubtitles(projectId, next);
    onUpdate(project.subtitles);
    if (selectedId === id) onSelect(null);
  };

  const splitAtPlayhead = async () => {
    const frame = playerRef.current?.getCurrentFrame() ?? 0;
    const ms = Math.floor((frame / 30) * 1000);
    const target = draft.find((s) => ms >= s.startMs && ms <= s.endMs);
    if (!target || ms - target.startMs < 200 || target.endMs - ms < 200) return;

    const a: Subtitle = { ...target, endMs: ms };
    const b: Subtitle = {
      id: crypto.randomUUID(),
      startMs: ms,
      endMs: target.endMs,
      text: target.text.slice(Math.ceil(target.text.length / 2)),
      words: [],
    };
    a.text = target.text.slice(0, Math.ceil(target.text.length / 2));
    const next = syncAllSubtitles(
      draft.flatMap((s) => (s.id === target.id ? [a, b] : [s]))
    );
    const project = await api.updateSubtitles(projectId, next);
    onUpdate(project.subtitles);
  };

  const selected = draft.find((s) => s.id === selectedId);

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
              Subtítulos
            </h3>
            <p className="text-[10px] text-zinc-500">{draft.length} segmentos</p>
          </div>
          <div className="flex gap-1">
            <button
              onClick={() => setModalOpen(true)}
              disabled={draft.length === 0}
              className="rounded-lg bg-profesia-orange/90 px-2 py-1 text-[10px] font-bold text-white hover:bg-profesia-orange disabled:opacity-40"
            >
              Editar palabras
            </button>
            <button
              onClick={splitAtPlayhead}
              title="Dividir en posición actual"
              className="rounded-lg bg-zinc-800 px-2 py-1 text-[10px] hover:bg-zinc-700"
            >
              Dividir
            </button>
            <button
              onClick={addSubtitle}
              className="rounded-lg bg-ig-purple/80 px-2 py-1 text-[10px] hover:bg-ig-purple"
            >
              + Nuevo
            </button>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-zinc-800">
          <div className="grid grid-cols-[28px_1fr_72px_32px] gap-1 bg-zinc-900/80 px-2 py-1.5 text-[10px] font-semibold uppercase text-zinc-500">
            <span>#</span>
            <span>Texto</span>
            <span>Inicio</span>
            <span />
          </div>
          <div className="max-h-72 overflow-y-auto">
            {draft.length === 0 && (
              <p className="p-4 text-center text-sm text-zinc-500">
                Transcribe el video para generar subtítulos
              </p>
            )}
            {draft.map((sub, index) => {
              const active = selectedId === sub.id;
              const dur = sub.endMs - sub.startMs;
              return (
                <div
                  key={sub.id}
                  onClick={() => {
                    onSelect(sub.id);
                    seekTo(sub.startMs);
                  }}
                  className={`grid cursor-pointer grid-cols-[28px_1fr_72px_32px] gap-1 border-t border-zinc-800/80 px-2 py-2 text-xs transition ${
                    active ? "bg-ig-pink/10" : "hover:bg-zinc-900/50"
                  }`}
                >
                  <span className="pt-1 text-zinc-500">{index + 1}</span>
                  <p className="line-clamp-2 text-sm leading-snug text-zinc-200">
                    {sub.text || (
                      <span className="italic text-zinc-600">Sin texto</span>
                    )}
                  </p>
                  <span className="pt-1 font-mono text-[10px] text-zinc-500">
                    {msToTime(sub.startMs)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteSubtitle(sub.id);
                    }}
                    className="text-red-400 hover:text-red-300"
                  >
                    ×
                  </button>
                  <div className="col-span-4 -mt-1 pl-7 text-[10px] text-zinc-600">
                    {formatDuration(dur)}
                    {sub.words && sub.words.length > 0 && (
                      <span> · {sub.words.length} palabras</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {selected && (
          <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3 text-xs text-zinc-400">
            <p className="mb-1 font-semibold text-zinc-300">
              Segmento #{draft.findIndex((s) => s.id === selected.id) + 1}
            </p>
            <p className="line-clamp-3 text-zinc-300">{selected.text}</p>
            <button
              onClick={() => seekTo(selected.startMs)}
              className="mt-2 rounded bg-zinc-800 px-2 py-1 hover:bg-zinc-700"
            >
              Ir al inicio
            </button>
          </div>
        )}
      </div>

      <SubtitleBulkModal
        open={modalOpen}
        projectId={projectId}
        subtitles={draft}
        onClose={() => setModalOpen(false)}
        onSaved={(saved) => {
          setDraft(saved);
          onUpdate(saved);
        }}
      />
    </>
  );
}
