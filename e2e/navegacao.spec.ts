import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

const MODULOS = ["Max", "Conselho", "Império", "Imperium", "Vibe Coder", "Laboratórios", "Mundo das Ideias", "Assistente Pessoal"];
const ativo = (page: import("@playwright/test").Page) => page.locator(".mx-rail [aria-current='page']");

test("os oito módulos aparecem na barra lateral", async ({ page }) => {
  const erros = await abrir(page);
  const nav = page.getByRole("navigation", { name: "Módulos" });
  for (const nome of MODULOS) await expect(nav.getByRole("button", { name: new RegExp(`^${nome}`) })).toBeVisible();
  expect(erros).toEqual([]);
});

test("todo destino de todo módulo abre sem erro e fica marcado como atual", async ({ page }) => {
  test.setTimeout(240_000);
  const erros = await abrir(page);
  const nav = page.getByRole("navigation", { name: "Módulos" });
  const total = await page.evaluate(() => document.querySelectorAll(".mx-rail .mx-item").length);
  expect(total).toBeGreaterThanOrEqual(35);
  for (const nome of MODULOS) {
    await nav.getByRole("button", { name: new RegExp(`^${nome}`) }).click();
    const itens = nav.locator(`.mx-mod.aberto .mx-item`);
    const n = await itens.count();
    for (let i = 0; i < n; i++) {
      const it = nav.locator(`.mx-mod.aberto .mx-item`).nth(i);
      const rotulo = (await it.innerText()).trim();
      await it.click();
      await expect(ativo(page), `${nome} › ${rotulo}`).toHaveText(rotulo);
      await expect(page.locator(".console .body")).toBeVisible();
    }
  }
  expect(erros).toEqual([]);
});

test("paleta: Ctrl+K abre, busca por sinônimo, Enter navega, Esc fecha", async ({ page }) => {
  const erros = await abrir(page);
  await page.keyboard.press("Control+k");
  const pal = page.getByRole("dialog", { name: "Paleta de comandos" });
  await expect(pal).toBeVisible();
  await expect(pal.getByRole("combobox")).toBeFocused();
  await pal.getByRole("combobox").fill("dieta");
  await expect(pal.getByRole("option").first()).toContainText("Nutrição");
  await page.keyboard.press("Enter");
  await expect(pal).toBeHidden();
  await expect(ativo(page)).toHaveText("Nutrição");
  await page.keyboard.press("Control+k");
  await page.keyboard.press("Escape");
  await expect(pal).toBeHidden();
  expect(erros).toEqual([]);
});

test("paleta acha conversas e envia a frase ao Max quando nada casa", async ({ page }) => {
  await abrir(page);
  await page.getByLabel("Comando ou mensagem").fill("meu codigo secreto alfa123");
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.locator(".msg.user").last()).toContainText("alfa123");
  await page.keyboard.press("Control+k");
  const pal = page.getByRole("dialog", { name: "Paleta de comandos" });
  await pal.getByRole("combobox").fill("alfa123");
  await expect(pal.getByRole("option").filter({ hasText: "alfa123" }).first()).toBeVisible();
  await pal.getByRole("combobox").fill("zzqx frase sem módulo");
  await expect(pal.getByRole("option").last()).toContainText("Perguntar ao Max");
});

test("atalhos: G + letra troca de módulo e ? abre a ajuda", async ({ page }) => {
  await abrir(page);
  await page.locator("body").click({ position: { x: 700, y: 300 } });
  await page.keyboard.press("g");
  await page.keyboard.press("v");
  await expect(ativo(page)).toHaveText("Agente de código e pesquisa");
  await page.keyboard.press("?");
  await expect(page.getByRole("dialog", { name: "Atalhos de teclado" })).toBeVisible();
  await page.keyboard.press("Escape");
  await page.keyboard.press("/");
  await expect(page.getByLabel("Comando ou mensagem")).toBeFocused();
});

test("histórico persistente: recarregar volta ao último destino", async ({ page }) => {
  await abrir(page);
  await page.getByRole("button", { name: /^Imperium/ }).click();
  await page.getByRole("button", { name: "Vendas", exact: true }).click();
  await expect(ativo(page)).toHaveText("Vendas");
  await page.reload();
  await expect(ativo(page)).toHaveText("Vendas");
  await page.keyboard.press("Control+k");
  await expect(page.getByRole("dialog", { name: "Paleta de comandos" }).getByRole("option").first()).toContainText("Vendas");
});

test("contexto preservado ao trocar de módulo (Vibe Coder)", async ({ page }) => {
  await abrir(page);
  await page.keyboard.press("g");
  await page.keyboard.press("v");
  const campo = page.getByLabel("Pedido para o agente");
  await campo.fill("analisar impacto do arquivo principal");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Max/ }).click();
  await page.getByRole("button", { name: "Treino", exact: true }).click();
  await page.getByRole("button", { name: /^Vibe Coder/ }).click();
  await page.getByRole("button", { name: "Agente de código e pesquisa" }).click();
  await expect(page.getByLabel("Pedido para o agente")).toHaveValue("analisar impacto do arquivo principal");
});

test("painel de conversa redimensiona por teclado e lembra a largura", async ({ page }) => {
  await abrir(page);
  const sep = page.getByRole("separator");
  const antes = (await page.locator(".console").boundingBox())!.width;
  await sep.focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  const depois = (await page.locator(".console").boundingBox())!.width;
  expect(depois).toBeGreaterThan(antes + 90);
  await page.reload();
  await page.waitForTimeout(800);
  const apos = (await page.locator(".console").boundingBox())!.width;
  expect(Math.abs(apos - depois)).toBeLessThan(3);
});

test("Conselho de IAs leva direto ao cartão do Conselho", async ({ page }) => {
  await abrir(page);
  await page.keyboard.press("g");
  await page.keyboard.press("c");
  await expect(ativo(page)).toHaveText("Conselho de IAs");
  await expect(page.locator("#conselho-ia")).toBeVisible();
});
