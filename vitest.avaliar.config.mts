import { defineConfig } from "vitest/config";
import path from "node:path";

/** Avaliação REAL contra os provedores (usa as chaves do ambiente). Não roda no `npm test`. */
export default defineConfig({
  resolve: { alias: { "@": path.resolve(import.meta.dirname, "src") } },
  test: { environment: "node", include: ["avaliacao/**/*.eval.ts"], testTimeout: 3_600_000, hookTimeout: 60_000 },
});
