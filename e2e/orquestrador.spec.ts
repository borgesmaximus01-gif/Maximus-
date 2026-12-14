import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

async function abrirAgente(page: import("@playwright/test").Page) {
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Vibe Coder/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Agente de código" }).first().click();
  const sec = page.getByRole("region", { name: "Orquestrador" });
  await expect(sec).toBeVisible();
  return sec;
}
const PLANO = JSON.stringify({ subtarefas: [
  { id: "a", titulo: "Buscar o dólar", pedido: "buscar o preço do dólar hoje", depende: [], como: "react" },
  { id: "b", titulo: "Média", pedido: "calcular a média", depende: ["a"], como: "simples" },
] });

test("orquestrador: pergunta simples usa o caminho leve; pedido em partes é dividido, falha no meio e é retomado", async ({ page }) => {
  await abrir(page);
  await page.route("**/api/turno", async (r) => {
    const m = JSON.parse(r.request().postData() ?? "{}").mensagens as { content: string }[];
    const sys = m[0].content;
    const texto = /Divida o pedido/.test(sys) ? PLANO : /Una os resultados/.test(sys) ? "Resumo final: dólar e média." : /Resolva só esta subtarefa/.test(sys) ? "média calculada" : "Inflação é a alta geral dos preços.";
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ texto }) });
  });
  let chamadasAgente = 0;
  let agenteOk = false;
  await page.route("**/api/agente", async (r) => {
    chamadasAgente++;
    if (!agenteOk) return r.fulfill({ status: 502, contentType: "application/json", body: JSON.stringify({ error: "rede caiu" }) });
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: JSON.stringify({ t: "fim", texto: "dólar R$ 5,00", passos: 1 }) + "\n" });
  });
  const sec = await abrirAgente(page);

  await sec.getByLabel("Pedido para o orquestrador").fill("o que é inflação?");
  await sec.getByRole("button", { name: "Resolver" }).click();
  await expect(sec.getByRole("status")).toContainText("Resposta simples");
  await expect(sec.getByLabel("Resultado do orquestrador")).toContainText("alta geral dos preços");

  await sec.getByLabel("Pedido para o orquestrador").fill("Primeiro pesquise na web o preço do dólar, depois calcule a média da semana e por fim escreva um resumo comparando.");
  await sec.getByRole("button", { name: "Resolver" }).click();
  await expect(sec.getByRole("status")).toContainText("Orquestrador (subtarefas)");
  await expect(sec.getByRole("alert")).toContainText("rede caiu", { timeout: 20_000 });
  expect(chamadasAgente).toBe(2); // uma segunda chance e nada além
  agenteOk = true;
  await sec.getByRole("button", { name: "Retomar orquestração interrompida" }).click();
  await expect(sec.getByLabel("Resultado do orquestrador")).toContainText("Resumo final", { timeout: 20_000 });
  await expect(sec.getByRole("list", { name: "Subtarefas" })).toContainText("feita");
  const tr = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.traces.v1") ?? "[]"));
  expect(tr.some((t: { ferramentas: { nome: string }[] }) => t.ferramentas[0]?.nome === "estrategia:orquestrador")).toBe(true);
});

test("orquestrador: pedido recorrente vira rotina real; material longo é lido por partes", async ({ page }) => {
  await abrir(page);
  await page.route("**/api/turno", async (r) => {
    const m = JSON.parse(r.request().postData() ?? "{}").mensagens as { content: string }[];
    const u = m[m.length - 1].content;
    const texto = /UM trecho/.test(m[0].content) ? (/CNPJ 12\.345/.test(u) ? "CNPJ 12.345.678/0001-90" : "NADA") : "O CNPJ é 12.345.678/0001-90 (trecho 3).";
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ texto }) });
  });
  const sec = await abrirAgente(page);
  await sec.getByLabel("Pedido para o orquestrador").fill("me avise todo dia das tarefas atrasadas");
  await sec.getByRole("button", { name: "Resolver" }).click();
  await expect(sec.getByRole("status")).toContainText("Rotina persistente");
  const rot = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.rotinas.v1") ?? "[]"));
  expect(rot).toHaveLength(1);
  expect(rot[0]).toMatchObject({ acao: "agente", cron: "0 8 * * *" });

  const lixo = "texto sem importância. ".repeat(500);
  await sec.getByLabel("Material longo").fill(`${lixo}${lixo}${lixo} CNPJ 12.345.678/0001-90 ${lixo}`);
  await sec.getByLabel("Pedido para o orquestrador").fill("qual o CNPJ citado no material?");
  await sec.getByRole("button", { name: "Resolver" }).click();
  await expect(sec.getByRole("status")).toContainText("Material longo");
  await expect(sec.getByLabel("Resultado do orquestrador")).toContainText("12.345.678/0001-90");
});
