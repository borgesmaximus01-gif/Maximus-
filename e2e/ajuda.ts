import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const axeSrc = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

/** Abre o app e coleta erros de console/página para a asserção final. */
export async function abrir(page: Page, largura = 1440, altura = 900) {
  const erros: string[] = [];
  page.on("pageerror", (e) => erros.push(`pageerror: ${e.message}`));
  page.on("console", (m) => m.type() === "error" && erros.push(`console: ${m.text()}`));
  await page.addInitScript({ content: axeSrc }); // via CDP: a Trusted Types da página bloqueia addScriptTag
  await page.setViewportSize({ width: largura, height: altura });
  await page.goto("/");
  await expect(page.locator(".app")).toBeVisible();
  await page.waitForTimeout(1200);
  return erros;
}

export async function axe(page: Page, contexto?: string) {
  return page.evaluate(async (ctx) => {
    // @ts-expect-error axe é injetado
    const r = await window.axe.run(ctx ? document.querySelector(ctx) : document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] });
    return r.violations.map((v: { id: string; impact: string; nodes: { target: string[] }[] }) => ({ id: v.id, impacto: v.impact, alvos: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
  }, contexto);
}
