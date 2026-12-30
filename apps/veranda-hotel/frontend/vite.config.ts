import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  root: __dirname,
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port: 5183,
    proxy: {
      "/api": "http://127.0.0.1:6103",
      "/.well-known": "http://127.0.0.1:6103",
      "/networks": "http://127.0.0.1:6103",
      "/mcp": "http://127.0.0.1:6103",
    },
  },
  build: {
    outDir: path.resolve(__dirname, "dist"),
    emptyOutDir: true,
  },
});
