import { useRef, useState } from "react";
import { api, Project } from "../api/client";

interface Props {
  project: Project;
  onUpdate: (project: Project) => void;
}

export function AudioPanel({ project, onUpdate }: Props) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const upload = async (file: File) => {
    setUploading(true);
    try {
      const updated = await api.uploadBackgroundAudio(project.id, file);
      onUpdate(updated);
    } finally {
      setUploading(false);
    }
  };

  const setBgVolume = async (volume: number) => {
    const updated = await api.patchBackgroundAudio(project.id, { volume });
    onUpdate(updated);
  };

  const setOriginalVolume = async (volume: number) => {
    const updated = await api.patchOriginalVolume(project.id, volume);
    onUpdate(updated);
  };

  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold uppercase tracking-wide text-zinc-400">
        Audio
      </h3>

      <div>
        <label className="mb-1 block text-xs text-zinc-500">Música de fondo</label>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload(file);
          }}
        />
        <button
          onClick={() => fileRef.current?.click()}
          disabled={uploading}
          className="w-full rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm hover:bg-zinc-800 disabled:opacity-50"
        >
          {uploading ? "Subiendo..." : project.backgroundAudio.file ? "Cambiar audio" : "Subir audio de fondo"}
        </button>
        {project.backgroundAudio.file && (
          <p className="mt-1 truncate text-xs text-zinc-500">{project.backgroundAudio.file}</p>
        )}
      </div>

      <div>
        <label className="mb-1 flex justify-between text-xs text-zinc-500">
          <span>Volumen fondo</span>
          <span>{Math.round(project.backgroundAudio.volume * 100)}%</span>
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={project.backgroundAudio.volume}
          onChange={(e) => setBgVolume(Number(e.target.value))}
          className="w-full"
        />
      </div>

      <div>
        <label className="mb-1 flex justify-between text-xs text-zinc-500">
          <span>Volumen original</span>
          <span>{Math.round(project.originalAudioVolume * 100)}%</span>
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={project.originalAudioVolume}
          onChange={(e) => setOriginalVolume(Number(e.target.value))}
          className="w-full"
        />
      </div>
    </div>
  );
}
