import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// S0-QA-001 — test runner. Scope ограничен src/ и tests/, чтобы Vitest НЕ сканировал
// зеркало спек-пакета (business/, App/) и node_modules.
// S1-DEAL-001: alias "@/" → src/ (тот же путь, что tsconfig paths) — shell-модули используют "@/".
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    globals: true,
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      "tests/**/*.{test,spec}.{ts,tsx}",
    ],
  },
});
