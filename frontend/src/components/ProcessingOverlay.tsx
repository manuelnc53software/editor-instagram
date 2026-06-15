import { subscribeJob } from "../api/client";

export type ProcessingStep = "upload" | "transcribe" | "enhance" | "cut" | "done";

interface Props {
  step: ProcessingStep;
  progress: number;
  message: string;
  fileName?: string;
}

const STEPS: { id: ProcessingStep; label: string }[] = [
  { id: "upload", label: "Subiendo video" },
  { id: "transcribe", label: "Transcribiendo" },
  { id: "enhance", label: "Mejorando con IA" },
  { id: "cut", label: "Recortando pausas" },
  { id: "done", label: "Listo" },
];

function stepIndex(step: ProcessingStep) {
  return STEPS.findIndex((s) => s.id === step);
}

export function ProcessingOverlay({ step, progress, message, fileName }: Props) {
  const current = stepIndex(step);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center rounded-[18px] bg-[#0B0E16]/95 backdrop-blur-sm">
      <div className="w-full max-w-sm px-6 text-center">
        <img
          src="/profesia/logo-white.png"
          alt="ProfesIA"
          className="mx-auto mb-6 h-10 w-auto opacity-90"
        />

        <h3 className="mb-1 text-lg font-bold text-white">Procesando tu Reel</h3>
        {fileName && (
          <p className="mb-4 truncate text-xs text-[var(--fg-on-dark-2)]">{fileName}</p>
        )}
        <p className="mb-6 text-sm text-white/80">{message}</p>

        <div className="mb-4 h-2 overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-profesia-orange transition-all duration-500"
            style={{ width: `${Math.max(4, progress)}%`, boxShadow: "var(--sh-orange)" }}
          />
        </div>
        <p className="mb-6 text-xs text-[var(--fg-on-dark-2)]">{Math.round(progress)}%</p>

        <div className="space-y-2 text-left">
          {STEPS.slice(0, 4).map((s, i) => {
            const done = i < current;
            const active = i === current;
            return (
              <div
                key={s.id}
                className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm ${
                  active
                    ? "bg-profesia-orange/15 text-white"
                    : done
                      ? "text-[var(--success)]"
                      : "text-white/30"
                }`}
              >
                <span
                  className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                    done
                      ? "bg-[var(--success)]/20 text-[var(--success)]"
                      : active
                        ? "bg-profesia-orange/30 text-profesia-orange"
                        : "bg-white/10 text-white/30"
                  }`}
                >
                  {done ? "✓" : i + 1}
                </span>
                {s.label}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function runProcessingJob(
  jobId: string,
  onUpdate: (progress: number, message: string, step: ProcessingStep) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const unsub = subscribeJob(jobId, (data) => {
      const progress = data.progress ?? 0;
      let step: ProcessingStep = "transcribe";
      if (progress < 15) step = "upload";
      else if (progress < 32) step = "transcribe";
      else if (progress < 52) step = "enhance";
      else if (progress < 100) step = "cut";
      else step = "done";

      onUpdate(progress, data.message || "Procesando...", step);

      if (data.status === "completed") {
        unsub();
        resolve();
      }
      if (data.status === "failed") {
        unsub();
        reject(new Error(data.message || "Error al procesar"));
      }
    });
  });
}
