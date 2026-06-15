import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

const remotionSrc = path.resolve(__dirname, "../remotion/src");
const nodeModules = path.resolve(__dirname, "node_modules");

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@remotion-compositions": remotionSrc,
      remotion: path.join(nodeModules, "remotion"),
      "@remotion/player": path.join(nodeModules, "@remotion/player"),
      react: path.join(nodeModules, "react"),
      "react-dom": path.join(nodeModules, "react-dom"),
      "react/jsx-runtime": path.join(nodeModules, "react/jsx-runtime"),
      "react/jsx-dev-runtime": path.join(
        nodeModules,
        "react/jsx-dev-runtime"
      ),
    },
    dedupe: ["react", "react-dom", "remotion"],
  },
  server: {
    host: "0.0.0.0",
    port: 5173,
    fs: {
      allow: [path.resolve(__dirname, ".."), nodeModules],
    },
  },
  optimizeDeps: {
    include: ["remotion", "@remotion/player", "react", "react-dom"],
  },
});
