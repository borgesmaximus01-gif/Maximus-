import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

/** Teste funcional 4 (interface): Python real no navegador sob a política de segurança do site (CSP), terminal, arquivos e CodeAct com IA simulada só na ponta do modelo. */
test("ambiente isolado: Python persistente, terminal e arquivos rodam de verdade no navegador", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy|violat/i.test(m.text())) erros.push(m.text()); });
  await abrir(page);
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Vibe Coder/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Agente de código" }).first().click();
  const sec = page.getByRole("region", { name: "Ambiente de execução isolado" });
  await expect(sec).toBeVisible();

  await sec.getByLabel("Código Python").fill("x = 6 * 7\nprint('resposta:', x)");
  await sec.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(sec.getByLabel("Saída do Python")).toContainText("resposta: 42", { timeout: 90_000 });
  // REPL persistente: x continua vivo na chamada seguinte
  await sec.getByLabel("Código Python").fill("print(x + 1)");
  await sec.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(sec.getByLabel("Saída do Python")).toContainText("43");
  // sem rede nem js
  await sec.getByLabel("Código Python").fill("import socket");
  await sec.getByRole("button", { name: "Executar", exact: true }).click();
  await expect(sec.getByLabel("Saída do Python")).toContainText("Error");

  await sec.getByRole("tab", { name: "Terminal" }).click();
  await sec.getByLabel("Comando do terminal").fill("echo oi mundo > a.txt && cat a.txt");
  await sec.getByRole("button", { name: "Executar comando" }).click();
  await expect(sec.getByLabel("Terminal", { exact: true })).toContainText("oi mundo");

  await sec.getByRole("tab", { name: "Arquivos" }).click();
  await sec.getByRole("button", { name: "a.txt" }).click();
  await expect(sec.getByLabel("Conteúdo de a.txt")).toHaveValue(/oi mundo/);
  expect(erros).toEqual([]);
});

test("Max programa: gera código, executa de verdade, vê o erro e corrige", async ({ page }) => {
  await abrir(page);
  const respostas = ["```python\nprint(1/0)\n```", "```python\nprint(sum([2,3,5,7,11]))\n```", '{"resposta":"A soma é 28."}'];
  let i = 0;
  await page.route("**/api/turno", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ texto: respostas[i++] }) }));
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Vibe Coder/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Agente de código" }).first().click();
  const sec = page.getByRole("region", { name: "Ambiente de execução isolado" });
  await sec.getByRole("tab", { name: "Max programa" }).click();
  await sec.getByLabel("Tarefa para o Max programar").fill("some os primeiros cinco primos");
  await sec.getByRole("button", { name: "Programar e executar" }).click();
  const passos = sec.getByRole("list", { name: "Passos executados" });
  await expect(passos).toContainText("ZeroDivisionError", { timeout: 90_000 });
  await expect(passos).toContainText("28");
  await expect(sec.getByText("A soma é 28.")).toBeVisible();
});
