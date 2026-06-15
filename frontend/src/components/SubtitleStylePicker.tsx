import { api, SUBTITLE_STYLES, SubtitleStyleId } from "../api/client";

interface Props {
  current: SubtitleStyleId;
  onChange: (style: SubtitleStyleId) => void;
}

export function SubtitleStylePicker({ current, onChange }: Props) {
  return (
    <div className="space-y-2">
      <h3 className="text-xs font-bold uppercase tracking-widest text-profesia-orange">
        Estilo de subtítulos
      </h3>
      <div className="grid grid-cols-3 gap-2">
        {SUBTITLE_STYLES.map((style) => (
          <button
            key={style.id}
            onClick={() => onChange(style.id)}
            className={`rounded-xl border p-2 text-left transition ${
              current === style.id
                ? "border-profesia-orange bg-profesia-orange/15 ring-1 ring-profesia-orange"
                : "border-white/10 bg-white/5 hover:border-white/20"
            }`}
          >
            <div
              className={`mb-1 flex h-10 items-center justify-center rounded-lg text-lg font-bold ${
                style.id === "neon"
                  ? "bg-profesia-dark text-cyan-400"
                  : style.id === "bounce"
                    ? "bg-gradient-to-r from-profesia-navy to-profesia-orange text-white"
                    : style.id === "word-pop"
                      ? "bg-profesia-orange text-white"
                      : "bg-profesia-navy text-white"
              }`}
            >
              {style.preview}
            </div>
            <p className="text-xs font-semibold text-white">{style.name}</p>
            <p className="text-[10px] text-[var(--fg-on-dark-2)]">{style.description}</p>
          </button>
        ))}
      </div>
    </div>
  );
}

export async function changeSubtitleStyle(
  projectId: string,
  style: SubtitleStyleId
) {
  return api.setSubtitleStyle(projectId, style);
}
