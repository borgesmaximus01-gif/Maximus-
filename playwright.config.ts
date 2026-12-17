import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

/** E2E no navegador real contra `next start` (build de produção local). Homologação local, não produção. */
const chromium = process.env.PW_CHROMIUM_PATH || (existsSync("/opt/pw-browsers/chromium") ? "/opt/pw-browsers/chromium" : undefined);
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: { baseURL: "http://localhost:3100", trace: "off", launchOptions: { executablePath: chromium, args: ["--no-sandbox"] } },
  webServer: { command: "npx next start -p 3100", url: "http://localhost:3100", reuseExistingServer: true, timeout: 120_000 },
});
