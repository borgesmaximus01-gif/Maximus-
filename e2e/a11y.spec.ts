import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";

// axe-core injeta script: só neste contexto a CSP é ignorada (o app em si continua com a CSP no teste de console).
test.use({ bypassCSP: true });
const axe = readFileSync("node_modules/axe-core/axe.min.js", "utf8");

for (const [nome, ir] of [
  ["home", async (p: import("@playwright/test").Page) => { await p.goto("/"); await p.getByRole("textbox", { name: "Comando ou mensagem" }).waitFor(); await p.locator(".boot").waitFor({ state: "detached", timeout: 15000 }).catch(() => {}); }],
  ["conexões", async (p: import("@playwright/test").Page) => { await p.goto("/"); await p.getByRole("button", { name: /^Império/ }).first().click(); await p.getByRole("button", { name: /Conexões/ }).first().click(); await p.getByRole("heading", { name: "Ecossistema: modelos e agentes" }).waitFor(); }],
] as const) {
  test(`acessibilidade (axe, WCAG A/AA) sem violação grave: ${nome}`, async ({ page }) => {
    await ir(page);
    await page.evaluate(axe);
    const r = await page.evaluate(async () => {
      // @ts-expect-error axe vem do script injetado
      const x = await window.axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21aa"] });
      return x.violations.filter((v: { impact: string }) => v.impact === "serious" || v.impact === "critical").map((v: { id: string; nodes: { target: string[] }[] }) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | ")}`);
    });
    expect(r).toEqual([]);
  });
}
