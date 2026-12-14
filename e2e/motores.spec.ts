import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

const sse = (...p: string[]) => p.map((t) => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`).join("") + "data: [DONE]\n\n";

/** Teste funcional 9 (interface): motor local sondado, ordem de fallback, chat pelo motor e queda do primeiro assumida pelo segundo, sob a CSP real do site. */
test("motores locais: sondagem, ordem, chat e fallback", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => { if (/Content Security Policy/i.test(m.text())) erros.push(m.text()); });
  await abrir(page);
  let vllmVivo = true;
  await page.route("http://127.0.0.1:11434/api/tags", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ models: [{ name: "llama3.2:3b" }] }) }));
  await page.route("http://127.0.0.1:8000/v1/models", (r) => r.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ data: [{ id: "vllm-modelo" }] }) }));
  await page.route(/http:\/\/127\.0\.0\.1:(8080|30000)\//, (r) => r.abort());
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "POST, GET, OPTIONS" };
  const stream = (r: import("@playwright/test").Route, corpo: string) => (r.request().method() === "OPTIONS" ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ status: 200, contentType: "text/event-stream", headers: cors, body: corpo }));
  await page.route("http://127.0.0.1:11434/v1/chat/completions", (r) => stream(r, sse("Resposta ", "do Ollama.")));
  await page.route("http://127.0.0.1:8000/v1/chat/completions", (r) => (vllmVivo || r.request().method() === "OPTIONS" ? stream(r, sse("Resposta do vLLM.")) : r.abort()));

  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Conselho/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Conexões e cofre" }).first().click();
  const sec = page.getByRole("region", { name: "Motores de IA locais" });
  await expect(sec).toBeVisible();
  await sec.getByRole("button", { name: "Procurar motores no meu computador" }).click();
  const lista = sec.getByRole("list", { name: "Motores encontrados" });
  await expect(lista).toContainText("rodando, 1 modelo(s)");
  await expect(lista.getByRole("listitem").filter({ hasText: "llama.cpp" })).toContainText("indisponível");
  const ordem = sec.getByRole("list", { name: "Ordem dos motores" });
  await ordem.getByLabel("vLLM").check();
  await ordem.getByLabel("Ollama").check();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.motores.v1") ?? "{}").ordem)).toEqual(["vllm", "ollama"]);

  const enviar = async (t: string) => {
    await page.getByLabel("Comando ou mensagem").fill(t);
    await page.getByRole("button", { name: "Enviar" }).click();
  };
  await enviar("explique por que o céu é azul com detalhes");
  await expect(page.locator(".msg").last()).toContainText("Resposta do vLLM.", { timeout: 15_000 });
  vllmVivo = false; // o vLLM desconecta
  await enviar("agora explique por que o mar parece azul também");
  await expect(page.locator(".msg").last()).toContainText("Resposta do Ollama.", { timeout: 15_000 });
  await page.waitForTimeout(600);
  const tr = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.traces.v1") ?? "[]"));
  expect(tr[0].modelos).toEqual(["vllm · vllm-modelo"]);
  expect(tr[1].modelos).toEqual(["ollama · llama3.2:3b"]);
  expect(tr[1].caiu[0]).toContain("vLLM");
  expect(erros).toEqual([]);
});
