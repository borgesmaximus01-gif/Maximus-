import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

const LARGURAS: [number, number][] = [[320, 700], [360, 740], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];

for (const [w, h] of LARGURAS) {
  test(`sem rolagem horizontal e com navegação utilizável a ${w}px`, async ({ page }) => {
    const erros = await abrir(page, w, h);
    const ov = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(ov.sw).toBeLessThanOrEqual(ov.cw);
    if (w <= 960) {
      await expect(page.getByRole("navigation", { name: "Navegação principal" })).toBeVisible();
      await expect(page.getByRole("navigation", { name: "Módulos" })).toBeHidden();
      const caixas = await page.locator(".mx-doca button").evaluateAll((els) => els.map((e) => e.getBoundingClientRect().height));
      for (const c of caixas) expect(c).toBeGreaterThanOrEqual(48);
    } else {
      await expect(page.getByRole("navigation", { name: "Módulos" })).toBeVisible();
    }
    await page.screenshot({ path: `docs/capturas/redesign/depois-home-${w}.png` });
    expect(erros).toEqual([]);
  });
}

test("gaveta de módulos no celular abre, lista os oito e navega", async ({ page }) => {
  await abrir(page, 390, 844);
  await page.getByRole("button", { name: "Módulos" }).click();
  const g = page.getByRole("dialog", { name: "Todos os módulos" });
  await expect(g).toBeVisible();
  await expect(g.locator(".mx-mod")).toHaveCount(8);
  await page.screenshot({ path: "docs/capturas/redesign/depois-gaveta-390.png" });
  await g.getByRole("button", { name: /^Laboratórios/ }).click();
  await g.getByRole("button", { name: "Estúdio 3D" }).click();
  await expect(g).toBeHidden();
  await expect(page.locator(".tabs [aria-selected='true']")).toContainText("Estúdio 3D");
});

test("campo de mensagem fica acima da doca e é tocável a 360px", async ({ page }) => {
  await abrir(page, 360, 740);
  const campo = page.getByLabel("Comando ou mensagem");
  await campo.scrollIntoViewIfNeeded();
  const c = (await campo.boundingBox())!;
  const d = (await page.locator(".mx-doca").boundingBox())!;
  expect(c.y + c.height).toBeLessThanOrEqual(d.y + 1);
  expect(c.height).toBeGreaterThanOrEqual(44);
});
