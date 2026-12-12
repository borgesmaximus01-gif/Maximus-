import { defineConfig } from "@playwright/test";

/** Testes de navegador contra a build de produção (a CSP de desenvolvimento é mais frouxa e esconderia erros reais). */
export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", viewport: { width: 1440, height: 900 }, trace: "off" },
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: true, timeout: 60_000 },
});
