import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

test("chip do modelo ativo mostra o estado real e leva ao Conselho", async ({ page }) => {
  await abrir(page);
  const chip = page.locator(".mx-modelo-ia");
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page.locator(".mx-rail [aria-current='page']")).toHaveText("Conselho de IAs");
});

test("anexo de texto entra na mensagem e é removível", async ({ page }) => {
  await abrir(page);
  await page.locator('input[type="file"]').setInputFiles({ name: "notas.md", mimeType: "text/markdown", buffer: Buffer.from("# Notas\nitem zeta987") });
  await expect(page.getByRole("list", { name: "Anexos desta mensagem" })).toContainText("notas.md");
  await page.getByLabel("Comando ou mensagem").fill("resuma");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.locator(".msg.user").last()).toContainText("zeta987");
  await expect(page.getByRole("list", { name: "Anexos desta mensagem" })).toHaveCount(0);
  await page.locator('input[type="file"]').setInputFiles({ name: "x.exe", mimeType: "application/octet-stream", buffer: Buffer.from("MZ") });
  await expect(page.getByRole("list", { name: "Anexos desta mensagem" })).toHaveCount(0);
});
