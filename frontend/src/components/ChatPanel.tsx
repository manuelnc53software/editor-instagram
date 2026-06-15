import { useState } from "react";
import { api, Project } from "../api/client";

interface Props {
  project: Project;
  onUpdate: (project: Project) => void;
}

export function ChatPanel({ project, onUpdate }: Props) {
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!message.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const result = await api.chat(project.id, message.trim());
      onUpdate(result.project);
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al enviar mensaje");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-zinc-400">
        Chat Gemini
      </h3>

      <div className="flex-1 space-y-3 overflow-y-auto rounded-xl border border-zinc-800 bg-zinc-900/40 p-3">
        {project.chatHistory.length === 0 && (
          <p className="text-sm text-zinc-500">
            Pide cambios en lenguaje natural: &quot;Elimina silencios&quot;, &quot;Corrige el subtítulo 2&quot;, &quot;Baja la música&quot;...
          </p>
        )}
        {project.chatHistory.map((msg, i) => (
          <div
            key={i}
            className={`rounded-lg px-3 py-2 text-sm ${
              msg.role === "user"
                ? "ml-6 bg-ig-purple/30"
                : "mr-6 bg-zinc-800"
            }`}
          >
            <p>{msg.content}</p>
            {msg.actions && msg.actions.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {msg.actions.map((action, j) => (
                  <span
                    key={j}
                    className="rounded-full bg-zinc-700 px-2 py-0.5 text-[10px] text-zinc-300"
                  >
                    {action}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}

      <div className="mt-3 flex gap-2">
        <input
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && !loading && send()}
          placeholder="Describe la edición..."
          className="flex-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-sm"
        />
        <button
          onClick={send}
          disabled={loading || !message.trim()}
          className="rounded-lg bg-gradient-to-r from-ig-purple to-ig-pink px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {loading ? "..." : "Enviar"}
        </button>
      </div>
    </div>
  );
}
