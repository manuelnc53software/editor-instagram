import { useEffect, useState } from "react";
import {
  api,
  formatDuration,
  msToTime,
  Subtitle,
  SubtitleWord,
} from "../api/client";
import { syncAllSubtitles, syncTextFromWords, syncWordsFromText } from "../utils/subtitles";

interface Props {
  open: boolean;
  projectId: string;
  subtitles: Subtitle[];
  onClose: () => void;
  onSaved: (subtitles: Subtitle[]) => void;
}

function ensureWords(sub: Subtitle): Subtitle {
  if (sub.words?.length) return sub;
  return syncWordsFromText(sub);
}

export function SubtitleBulkModal({
  open,
  projectId,
  subtitles,
  onClose,
  onSaved,
}: Props) {
  const [draft, setDraft] = useState<Subtitle[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [mode, setMode] = useState<"words" | "segments">("words");

  useEffect(() => {
    if (open) {
      setDraft(subtitles.map((s) => ensureWords({ ...s })));
      setError("");
      setMode("words");
    }
  }, [open, subtitles]);

  if (!open) return null;

  const updateWord = (subId: string, wordIndex: number, word: string) => {
    setDraft((prev) =>
      prev.map((s) => {
        if (s.id !== subId || !s.words) return s;
        const words = s.words.map((w, i) =>
          i === wordIndex ? { ...w, word } : w
        );
        return syncTextFromWords({ ...s, words });
      })
    );
  };

  const updateSegmentText = (id: string, text: string) => {
    setDraft((prev) =>
      prev.map((s) => (s.id === id ? syncWordsFromText({ ...s, text }) : s))
    );
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      const synced = syncAllSubtitles(draft);
      const project = await api.updateSubtitles(projectId, synced);
      onSaved(project.subtitles);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col">
      <div
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        aria-hidden
        onClick={onClose}
      />
      <div className="relative flex min-h-0 flex-1 items-center justify-center p-4 sm:p-6">
        <div
          className="flex h-[min(90vh,calc(100dvh-2rem))] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E16] shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex-shrink-0 border-b border-white/10 px-6 py-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-white">Editar subtítulos</h2>
                <p className="mt-1 text-xs text-[var(--fg-on-dark-2)]">
                  {draft.length} segmentos · Palabra por palabra
                </p>
              </div>
              <div className="flex rounded-full border border-white/10 p-0.5 text-[10px]">
                <button
                  onClick={() => setMode("words")}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    mode === "words"
                      ? "bg-profesia-orange text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Por palabra
                </button>
                <button
                  onClick={() => setMode("segments")}
                  className={`rounded-full px-3 py-1 font-semibold transition ${
                    mode === "segments"
                      ? "bg-profesia-orange text-white"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Por bloque
                </button>
              </div>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 py-4">
            <div className="space-y-3 pb-2">
              {draft.map((sub, index) => (
                <div
                  key={sub.id}
                  className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-3"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-profesia-orange">
                      #{index + 1}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-500">
                      {msToTime(sub.startMs)} → {msToTime(sub.endMs)} ·{" "}
                      {formatDuration(sub.endMs - sub.startMs)}
                      {sub.words?.length ? ` · ${sub.words.length} palabras` : ""}
                    </span>
                  </div>

                  {mode === "words" && sub.words && sub.words.length > 0 ? (
                    <WordGrid
                      words={sub.words}
                      onChange={(wordIndex, word) =>
                        updateWord(sub.id, wordIndex, word)
                      }
                    />
                  ) : (
                    <textarea
                      rows={3}
                      value={sub.text}
                      onChange={(e) => updateSegmentText(sub.id, e.target.value)}
                      className="w-full resize-y rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm leading-relaxed text-zinc-100 focus:border-profesia-orange/50 focus:outline-none"
                      placeholder="Texto del subtítulo..."
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="flex-shrink-0 border-t border-white/10 bg-[#0B0E16] px-6 py-4">
            {error && <p className="mb-3 text-xs text-red-400">{error}</p>}
            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                disabled={saving}
                className="btn-secondary !px-4 !py-2 !text-xs disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                onClick={save}
                disabled={saving}
                className="btn-primary !px-5 !py-2 !text-xs disabled:opacity-50"
              >
                {saving ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function WordGrid({
  words,
  onChange,
}: {
  words: SubtitleWord[];
  onChange: (index: number, word: string) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {words.map((w, i) => (
        <label
          key={`${w.startMs}-${i}`}
          className="group flex flex-col gap-0.5"
          title={`${msToTime(w.startMs)} → ${msToTime(w.endMs)}`}
        >
          <input
            value={w.word}
            onChange={(e) => onChange(i, e.target.value)}
            className="min-w-[3rem] max-w-[140px] rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-1.5 text-sm font-medium text-zinc-100 focus:border-profesia-orange/60 focus:outline-none group-hover:border-zinc-500"
          />
          <span className="text-center font-mono text-[9px] text-zinc-600">
            {msToTime(w.startMs)}
          </span>
        </label>
      ))}
    </div>
  );
}
