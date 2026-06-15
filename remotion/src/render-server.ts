import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { REELS_COMPOSITION_ID } from "./types.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3001);

const app = express();
app.use(express.json({ limit: "50mb" }));

let bundled: string | null = null;

async function getBundle(): Promise<string> {
  if (bundled) return bundled;
  bundled = await bundle({
    entryPoint: path.join(__dirname, "Root.tsx"),
    webpackOverride: (config) => config,
  });
  return bundled;
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.post("/render", async (req, res) => {
  const { jobId, outputPath, inputProps } = req.body;

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  const send = (data: Record<string, unknown>) => {
    res.write(`data: ${JSON.stringify(data)}\n\n`);
  };

  try {
    send({ jobId, status: "running", progress: 10, message: "Empaquetando composición..." });

    const serveUrl = await getBundle();
    const composition = await selectComposition({
      serveUrl,
      id: REELS_COMPOSITION_ID,
      inputProps,
    });

    send({ jobId, status: "running", progress: 20, message: "Renderizando video..." });

    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outputPath,
      inputProps,
      onProgress: ({ progress }) => {
        send({
          jobId,
          status: "running",
          progress: 20 + progress * 75,
          message: `Renderizando... ${Math.round(progress * 100)}%`,
        });
      },
    });

    send({ jobId, status: "completed", progress: 100, message: "Render completado" });
    res.end();
  } catch (error) {
    const message = error instanceof Error ? error.message : "Error desconocido";
    send({ jobId, status: "failed", progress: 0, error: message });
    res.end();
  }
});

app.listen(PORT, () => {
  console.log(`Remotion render server on port ${PORT}`);
});
