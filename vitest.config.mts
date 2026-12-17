import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  // tests/real gasta o limite grátis dos provedores: só roda por `npm run validar:real`
  test: { environment: "node", include: ["tests/**/*.test.ts"], exclude: ["tests/real/**", "node_modules/**"] },
});
