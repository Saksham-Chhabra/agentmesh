import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: 5181,
    proxy: {
      "/api": "http://127.0.0.1:6101",
      "/.well-known": "http://127.0.0.1:6101",
      "/networks": "http://127.0.0.1:6101",
      "/mcp": "http://127.0.0.1:6101",
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
});
