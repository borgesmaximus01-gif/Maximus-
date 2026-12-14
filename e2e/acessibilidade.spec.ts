import { expect, test } from "@playwright/test";
import { abrir, axe } from "./ajuda";

const graves = (v: { impacto: string }[]) => v.filter((x) => x.impacto === "critical" || x.impacto === "serious");

test("axe: início no desktop", async ({ page }) => {
  await abrir(page);
  const v = await axe(page);
  console.log("axe desktop:", JSON.stringify(v));
  expect(graves(v)).toEqual([]);
});

test("axe: início no celular", async ({ page }) => {
  await abrir(page, 390, 844);
  const v = await axe(page);
  console.log("axe mobile:", JSON.stringify(v));
  expect(graves(v)).toEqual([]);
});

test("axe: paleta e gaveta abertas", async ({ page }) => {
  await abrir(page);
  await page.keyboard.press("Control+k");
  await page.getByRole("combobox", { name: /Buscar módulos/ }).fill("a");
  const v = await axe(page, "dialog[open]");
  console.log("axe paleta:", JSON.stringify(v));
  expect(graves(v)).toEqual([]);
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Módulos" }).click();
  const g = await axe(page, "dialog[open]");
  console.log("axe gaveta:", JSON.stringify(g));
  expect(graves(g)).toEqual([]);
});

test("axe: cada destino de cada módulo, sem violações graves", async ({ page }) => {
  test.setTimeout(300_000);
  await abrir(page);
  const nav = page.getByRole("navigation", { name: "Módulos" });
  const achados: Record<string, unknown> = {};
  const mods = await nav.locator(".mx-mod-cab").count();
  for (let m = 0; m < mods; m++) {
    await nav.locator(".mx-mod-cab").nth(m).click();
    const n = await nav.locator(".mx-mod.aberto .mx-item").count();
    for (let i = 0; i < n; i++) {
      const it = nav.locator(".mx-mod.aberto .mx-item").nth(i);
      const nome = (await it.innerText()).trim();
      await it.click();
      await page.waitForTimeout(400);
      const g = graves(await axe(page));
      if (g.length) achados[nome] = g;
    }
  }
  console.log("axe por destino:", JSON.stringify(achados));
  expect(achados).toEqual({});
});
