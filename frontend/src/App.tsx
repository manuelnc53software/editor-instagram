import { useRef, useState } from "react";
import { PlayerRef } from "@remotion/player";
import { api, Project, SubtitleStyleId } from "./api/client";
import { useCreateProject, useProject } from "./hooks/useProject";
import { VideoPreview } from "./components/VideoPreview";
import { SubtitleEditor } from "./components/SubtitleEditor";
import { SubtitleStylePicker, changeSubtitleStyle } from "./components/SubtitleStylePicker";
import { AudioPanel } from "./components/AudioPanel";
import { ChatPanel } from "./components/ChatPanel";
import { Timeline } from "./components/Timeline";
import { ExportButton } from "./components/ExportButton";
import {
  ProcessingOverlay,
  ProcessingStep,
  runProcessingJob,
} from "./components/ProcessingOverlay";

export default function App() {
  const createProject = useCreateProject();
  const [projectId, setProjectId] = useState<string | null>(null);
  const { data: project, setProject, invalidate } = useProject(projectId);
  const playerRef = useRef<PlayerRef>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const [silenceMinGap, setSilenceMinGap] = useState(300);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [processing, setProcessing] = useState<{
    active: boolean;
    step: ProcessingStep;
    progress: number;
    message: string;
    fileName?: string;
  }>({ active: false, step: "upload", progress: 0, message: "" });

  const runAutoProcess = async (id: string, fileName: string) => {
    setProcessing({
      active: true,
      step: "transcribe",
      progress: 12,
      message: "Transcribiendo con Whisper...",
      fileName,
    });

    try {
      const { jobId } = await api.processVideo(id, { minGapMs: silenceMinGap });
      await runProcessingJob(jobId, (progress, message, step) => {
        setProcessing((p) => ({ ...p, progress, message, step }));
      });
      setProcessing((p) => ({
        ...p,
        step: "done",
        progress: 100,
        message: "¡Video recortado y listo para editar!",
      }));
      await new Promise((r) => setTimeout(r, 800));
      const updated = await api.getProject(id);
      setProject(updated);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al procesar");
    } finally {
      setProcessing((p) => ({ ...p, active: false }));
    }
  };

  const uploadVideo = async (file: File) => {
    setProcessing({
      active: true,
      step: "upload",
      progress: 5,
      message: "Subiendo video...",
      fileName: file.name,
    });

    try {
      let p = project;
      if (!p) {
        p = await createProject.mutateAsync();
        setProjectId(p.id);
      }

      setProcessing((prev) => ({
        ...prev,
        progress: 15,
        message: "Guardando archivo...",
      }));

      const uploaded = await api.uploadVideo(p.id, file);
      setProjectId(uploaded.id);
      setProject(uploaded);

      await runAutoProcess(uploaded.id, file.name);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Error al subir");
      setProcessing((p) => ({ ...p, active: false }));
    }
  };

  const onStyleChange = async (style: SubtitleStyleId) => {
    if (!project) return;
    const updated = await changeSubtitleStyle(project.id, style);
    setProject(updated);
  };

  const hasVideo = !!(project?.sourceVideo || project?.editedVideo);

  return (
    <div className="min-h-screen bg-profesia-dark">
      <header className="relative overflow-hidden border-b border-white/10 bg-profesia-dark/90 backdrop-blur-md">
        <div className="profesia-hero-bg profesia-grain absolute inset-0 opacity-40" />
        <div className="relative mx-auto max-w-[1400px] px-6 py-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <img
                src="/profesia/logo-white.png"
                alt="ProfesIA"
                className="h-8 w-auto"
              />
              <div>
                <p className="eyebrow mb-1">Editor de Reels</p>
                <h1 className="text-lg font-black tracking-tight text-white">
                  Video <span className="hl">Instagram</span>
                </h1>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="video/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadVideo(file);
                }}
              />
              <button
                onClick={() => fileRef.current?.click()}
                disabled={processing.active}
                className="btn-primary disabled:opacity-50"
              >
                {processing.active ? "Procesando..." : "Subir video"}
              </button>

              {project && (
                <ExportButton
                  projectId={project.id}
                  hasVideo={hasVideo}
                  onExportComplete={() => invalidate()}
                />
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center gap-4 text-xs text-[var(--fg-on-dark-2)]">
            <label className="flex items-center gap-2">
              Pausa mínima: {silenceMinGap} ms
              <input
                type="range"
                min={150}
                max={1500}
                step={50}
                value={silenceMinGap}
                onChange={(e) => setSilenceMinGap(Number(e.target.value))}
                disabled={processing.active}
                className="w-32"
              />
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-[1400px] gap-6 p-6 xl:grid-cols-[1fr_420px]">
        <section className="space-y-4">
          {project || processing.active ? (
            <>
              {project && (
                <>
                  <VideoPreview
                    project={project}
                    playerRef={playerRef}
                    processing={processing}
                  />
                  <Timeline project={project} playerRef={playerRef} onUpdate={setProject} />
                </>
              )}
              {!project && processing.active && (
                <div className="relative mx-auto flex min-h-[520px] max-w-[360px] items-center justify-center rounded-[18px] border border-white/10 bg-black">
                  <ProcessingOverlay
                    step={processing.step}
                    progress={processing.progress}
                    message={processing.message}
                    fileName={processing.fileName}
                  />
                </div>
              )}
            </>
          ) : (
            <div
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files[0];
                if (file?.type.startsWith("video/")) uploadVideo(file);
              }}
              className="profesia-hero-bg profesia-grain relative flex min-h-[520px] cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[18px] border border-white/10 transition hover:border-profesia-orange/50"
            >
              <div className="relative z-10 text-center">
                <div className="mx-auto mb-6 flex h-24 w-24 items-center justify-center rounded-3xl bg-white/10 backdrop-blur">
                  <svg className="h-12 w-12 text-profesia-orange" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                </div>
                <p className="text-xl font-bold text-white">Suelta tu video aquí</p>
                <p className="mx-auto mt-2 max-w-sm text-sm text-[var(--fg-on-dark-2)]">
                  Transcripción, subtítulos animados y recorte automático de pausas
                </p>
                <button className="btn-primary mt-8">Seleccionar video</button>
              </div>
            </div>
          )}
        </section>

        {project && !processing.active && (
          <aside className="flex flex-col gap-4">
            <div className="card-profesia p-4">
              <SubtitleStylePicker
                current={project.subtitleStyle || "word-pop"}
                onChange={onStyleChange}
              />
            </div>

            <div className="card-profesia p-4">
              <SubtitleEditor
                projectId={project.id}
                subtitles={project.subtitles}
                selectedId={selectedSubtitleId}
                onSelect={setSelectedSubtitleId}
                onUpdate={(subs) => setProject({ ...project, subtitles: subs })}
                playerRef={playerRef}
              />
            </div>

            <div className="card-profesia p-4">
              <AudioPanel project={project} onUpdate={setProject} />
            </div>

            <div className="card-profesia min-h-[280px] p-4">
              <ChatPanel project={project} onUpdate={setProject} />
            </div>
          </aside>
        )}
      </main>
    </div>
  );
}
