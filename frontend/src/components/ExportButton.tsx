import { useState } from "react";
import { api, subscribeJob } from "../api/client";

interface Props {
  projectId: string;
  hasVideo: boolean;
  onExportComplete: () => void;
}

async function downloadExportFile(projectId: string) {
  const res = await fetch(api.exportUrl(projectId));
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "No se pudo descargar el export");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "reels-final.mp4";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

export function ExportButton({ projectId, hasVideo, onExportComplete }: Props) {
  const [progress, setProgress] = useState<number | null>(null);
  const [message, setMessage] = useState("");
  const [exportReady, setExportReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const exportVideo = async () => {
    setLoading(true);
    setExportReady(false);
    setProgress(0);
    setMessage("Iniciando export...");

    try {
      const { jobId } = await api.export(projectId);
      subscribeJob(jobId, async (data) => {
        setProgress(data.progress);
        setMessage(data.message);
        if (data.status === "completed") {
          setExportReady(true);
          onExportComplete();
          setLoading(false);
          setMessage("Export listo. Descargando...");
          try {
            setDownloading(true);
            await downloadExportFile(projectId);
            setMessage("Descarga completada");
          } catch (err) {
            setMessage(
              err instanceof Error ? err.message : "Error al descargar"
            );
          } finally {
            setDownloading(false);
          }
        }
        if (data.status === "failed") {
          setMessage(data.message || "Export falló");
          setLoading(false);
        }
      });
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error al exportar");
      setLoading(false);
    }
  };

  const retryDownload = async () => {
    setDownloading(true);
    setMessage("Descargando...");
    try {
      await downloadExportFile(projectId);
      setMessage("Descarga completada");
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Error al descargar");
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        onClick={exportVideo}
        disabled={!hasVideo || loading}
        className="btn-secondary disabled:opacity-50"
      >
        {loading ? "Exportando..." : "Exportar Reels"}
      </button>

      {progress !== null && (
        <div className="flex items-center gap-2 text-xs text-[var(--fg-on-dark-2)]">
          <div className="h-2 w-32 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full bg-profesia-orange transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>
          <span>{Math.round(progress)}%</span>
        </div>
      )}

      {message && (
        <span className="max-w-xs text-xs text-[var(--fg-on-dark-2)]">
          {message}
        </span>
      )}

      {exportReady && (
        <button
          onClick={retryDownload}
          disabled={downloading}
          className="btn-primary !px-3 !py-2 !text-xs disabled:opacity-50"
        >
          {downloading ? "Descargando..." : "Descargar MP4"}
        </button>
      )}
    </div>
  );
}
