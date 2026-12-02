import { defineConfig } from "vite";
import { fileURLToPath } from "node:url";
export default defineConfig({
  root: fileURLToPath(new URL("./client", import.meta.url)),
  envDir: fileURLToPath(new URL(".", import.meta.url)),
  server: { proxy: { "/api": "http://localhost:3001" } },
  build: { outDir: "dist" },
});
