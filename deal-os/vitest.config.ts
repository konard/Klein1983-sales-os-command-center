import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// S0-QA-001 — test runner. Scope ограничен src/ и tests/, чтобы Vitest НЕ сканировал
// зеркало спек-пакета (business/, App/) и node_modules.
export default defineConfig({
  plugins: [react()],
  test: {
    environment: "node",
    globals: true,
    include: [
      "src/**/*.{test,spec}.{ts,tsx}",
      "tests/**/*.{test,spec}.{ts,tsx}",
    ],
  },
});
