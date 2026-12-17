import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const abrirConexoes = async (page: Page) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Império/ }).first().click();
  await page.getByRole("button", { name: /Conexões/ }).first().click();
  await expect(page.getByRole("heading", { name: "Conselho de IAs" })).toBeVisible();
};

test("a home carrega sem erro de console nem violação da CSP", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  page.on("pageerror", (e) => erros.push(e.message));
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Comando ou mensagem" })).toBeVisible();
  expect(erros).toEqual([]);
});

test("conversa sem IA configurada: conta exata pelo núcleo local", async ({ page }) => {
  await page.goto("/");
  const caixa = page.getByRole("textbox", { name: "Comando ou mensagem" });
  await caixa.fill("quanto é 8 vezes 7?");
  await caixa.press("Enter");
  await expect(page.getByText("56").first()).toBeVisible({ timeout: 15_000 });
});

test("Ecossistema: nenhum modelo aparece como funcionando sem ter respondido", async ({ page }) => {
  await abrirConexoes(page);
  await expect(page.getByRole("heading", { name: "Ecossistema: modelos e agentes" })).toBeVisible();
  await expect(page.getByText(/0 de \d+ modelos medidos/)).toBeVisible();
  const estados = await page.locator("article:has(h3:text('Ecossistema')) tbody tr td:nth-child(3)").allInnerTexts();
  expect(estados.length).toBeGreaterThanOrEqual(15);
  expect(new Set(estados)).toEqual(new Set(["não testado"]));
  await expect(page.getByText("palpite").first()).toBeVisible();
});

test("métrica real gravada no navegador aparece no painel e zera", async ({ page }) => {
  await abrirConexoes(page);
  const k = "api.groq.com|openai/gpt-oss-120b";
  await page.evaluate((k) => localStorage.setItem("maximus.metricas.v1", JSON.stringify({ [k]: { n: 2, ok: 2, config: 0, limite: 0, queda: 0, vazio: 0, seqFalhas: 0, lat: 2500, latMax: 3000, qn: 1, qual: 1, ultimoOk: 1, ultimoErro: 0, ultimoStatus: 200 } })), k);
  await expect(page.getByText(/1 de \d+ modelos medidos/)).toBeVisible({ timeout: 10_000 });
  await expect(page.locator("tr", { hasText: "GPT-OSS" }).first().getByText("ok (medido)")).toBeVisible();
  await page.getByRole("button", { name: "Zerar medições" }).click();
  await expect(page.getByText(/0 de \d+ modelos medidos/)).toBeVisible();
});

test.describe("motor local (processo Python real)", () => {
  let proc: ChildProcess;
  let token = "";
  test.beforeAll(async () => {
    const dir = mkdtempSync(join(tmpdir(), "motor-"));
    const cfg = join(dir, "c.json");
    const proj = join(dir, "projeto");
    mkdirSync(proj);
    writeFileSync(join(proj, "a.txt"), "olá do projeto");
    writeFileSync(join(proj, ".env"), "SEGREDO=1");
    writeFileSync(cfg, JSON.stringify({ token: "a".repeat(43), porta: 47810, origens: ["http://localhost:3100"], computador: { pastas: [proj], comandos: [["python3", "-c", "print(6*7)"]] } }));
    proc = spawn(process.env.PYTHON_MOTOR || "python3", ["motor/maximus_motor.py"], { env: { ...process.env, MAXIMUS_MOTOR_CONFIG: cfg }, stdio: "ignore" });
    token = JSON.parse(readFileSync(cfg, "utf8")).token;
    for (let i = 0; i < 30; i++) {
      try {
        if ((await fetch("http://127.0.0.1:47810/saude", { headers: { "x-maximus-motor": token } })).ok) return;
      } catch {
        /* ainda subindo */
      }
      await new Promise((r) => setTimeout(r, 300));
    }
    throw new Error("o motor não subiu");
  });
  test.afterAll(() => proc?.kill());

  test("o card pareia com o motor e mostra só o que ele confirma", async ({ page }) => {
    await abrirConexoes(page);
    const card = page.locator("article:has(h3:text('Motor local'))");
    await expect(card.getByText("Desconectado")).toBeVisible();
    await card.getByLabel("Token do motor").fill(token);
    await card.getByRole("button", { name: "Conectar" }).click();
    await expect(card.getByText("Conectado", { exact: true })).toBeVisible({ timeout: 15_000 });
    await expect(card.locator("li", { hasText: "OpenJarvis" })).toContainText(/instalado|não instalado/);
    await expect(card.locator("li", { hasText: "DSPy" })).toContainText(/instalado|não instalado/);
    await expect(card.getByText("sem chave").first()).toBeVisible();
    // sem Ollama nem chave aqui, o teste não inventa modelo: diz que não há
    await card.getByRole("button", { name: "Testar modelos locais" }).click();
    await expect(card.getByRole("status")).toContainText(/Nenhum modelo local/, { timeout: 15_000 });
  });

  test("Max no computador: lista (sem segredos), executa só com aprovação e PARAR trava tudo", async ({ page }) => {
    await abrirConexoes(page);
    const motor = page.locator("article:has(h3:text('Motor local'))");
    await motor.getByLabel("Token do motor").fill(token);
    await motor.getByRole("button", { name: "Conectar" }).click();
    await expect(motor.getByText("Conectado", { exact: true })).toBeVisible({ timeout: 15_000 });
    const pc = page.getByLabel("Max no computador");
    await expect(pc.getByRole("status").first()).toHaveText("Ocioso", { timeout: 15_000 });
    await pc.getByRole("button", { name: "Propor" }).click(); // listar "."
    await expect(pc.getByLabel("Resultado")).toContainText("a.txt");
    await expect(pc.getByLabel("Resultado")).not.toContainText(".env");
    await pc.getByLabel("Ação").selectOption("executar");
    await pc.getByRole("button", { name: "Propor" }).click();
    const pedido = pc.getByRole("group", { name: /Pedido: executar/ });
    await expect(pedido).toBeVisible();
    await expect(pedido.getByRole("button", { name: "Executar" })).toHaveCount(0); // sem aprovar, nem aparece
    await pedido.getByRole("button", { name: "Aprovar" }).click();
    await pedido.getByRole("button", { name: "Executar" }).click();
    await expect(pc.getByLabel("Resultado")).toContainText("42");
    await expect(pc.locator("li", { hasText: "aprovado pelo dono" }).first()).toBeVisible({ timeout: 10_000 });
    await pc.getByRole("button", { name: "Parar tudo agora" }).click();
    await expect(pc.getByRole("status").first()).toHaveText("PARADO", { timeout: 10_000 });
    await expect(pc.getByRole("button", { name: "Propor" })).toBeDisabled();
  });

  test("token errado é recusado pelo motor", async ({ page }) => {
    await abrirConexoes(page);
    const card = page.locator("article:has(h3:text('Motor local'))");
    await card.getByLabel("Token do motor").fill("b".repeat(43));
    await card.getByRole("button", { name: "Conectar" }).click();
    await expect(card.getByRole("status")).toContainText(/Token do motor recusado/, { timeout: 15_000 });
  });
});

test("segurança de borda: origem externa e rota de aprovação sem dono são recusadas", async ({ request }) => {
  const corpo = { mode: "jarvis", messages: [{ role: "user", content: "oi" }] };
  expect((await request.post("/api/chat/stream", { data: corpo, headers: { origin: "https://evil.test" } })).status()).toBe(403);
  expect((await request.post("/api/max/aprovar", { data: { agente: "elo", acao: "enviar_mensagem", params: {} }, headers: { origin: "http://localhost:3100" } })).status()).toBe(403);
  expect((await request.get("/api/max/aprovar")).status()).toBe(405);
});

for (const [nome, w, h] of [["celular", 390, 800], ["tablet", 820, 1100], ["desktop", 1440, 900]] as const) {
  test(`sem rolagem horizontal no ${nome}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/");
    await expect(page.getByRole("textbox", { name: "Comando ou mensagem" })).toBeVisible();
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(sobra).toBeLessThanOrEqual(1);
  });
}

test("widgets do painel inicial mostram dados reais ou dizem que não há", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /^Rotina/ }).first().click();
  await page.getByRole("button", { name: "Hoje", exact: true }).click();
  const w = page.getByLabel("Painel inicial");
  await expect(w.getByLabel("Tarefas de hoje")).toBeVisible();
  await expect(w.getByLabel("Estado do ecossistema")).toContainText(/Modelos medidos: 0 de \d+/);
  await expect(w.getByLabel("Estado do ecossistema")).toContainText(/Motor local: (não pareado|verificando)/);
  await expect(w.getByLabel("Métricas medidas")).toContainText("Sem medições ainda");
  await w.getByRole("button", { name: "Rocky" }).click();
  await expect(page.getByRole("textbox", { name: "Comando ou mensagem" })).toBeVisible();
});

for (const [nome, w, h] of [["celular", 390, 800], ["tablet", 820, 1100], ["desktop", 1440, 900]] as const) {
  test(`Conexões e Hoje sem rolagem horizontal no ${nome}`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    await abrirConexoes(page);
    await expect(page.getByLabel("Max no computador")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
    await page.goto("/");
    await page.getByRole("button", { name: /^Rotina/ }).first().click();
    await page.getByRole("button", { name: "Hoje", exact: true }).click();
    await expect(page.getByLabel("Painel inicial")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1);
  });
}
