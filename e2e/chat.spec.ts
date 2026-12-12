import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

test("chip do modelo ativo mostra o estado real e leva ao Conselho", async ({ page }) => {
  await abrir(page);
  const chip = page.locator(".mx-modelo");
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page.locator(".mx-rail [aria-current='page']")).toHaveText("Conselho de IAs");
});
