import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

async function abrirSkills(page: import("@playwright/test").Page) {
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Laboratórios/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Cérebro" }).first().click();
  await page.getByRole("group", { name: "Seção do Cérebro" }).getByRole("button", { name: "Memória" }).click();
  const sec = page.getByRole("region", { name: "Skills do Max" });
  await expect(sec).toBeVisible();
  return sec;
}

/** Teste funcional 6 (interface): tarefa recorrente → sugestão de skill → rascunho → ativação; criação manual, otimização com proposta, aprovação e reversão. */
test("skills: sugerida por tarefa recorrente, otimizada com aprovação e revertida", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => {
    const t = [0, 1, 2, 3].map((i) => ({ id: `t${i}`, quando: 1000 + i, origem: "agente", agente: "max", tarefa: "geral", pedido: `calcule o imposto do cliente ${i} com a tabela de alíquotas`, modelos: [], caiu: [], ferramentas: [{ nome: "calcular", ok: true }], ms: 900, auto: { ok: true, motivo: "ok" } }));
    localStorage.setItem("maximus.traces.v1", JSON.stringify(t));
  });
  await page.reload();
  const sec = await abrirSkills(page);
  const sug = sec.getByRole("list", { name: "Skills sugeridas" });
  await expect(sug).toContainText("4 vezes");
  await sug.getByRole("button", { name: "Criar rascunho" }).click();
  await sec.getByRole("button", { name: /^Ativar Rotina/ }).click();
  await expect(sec.getByRole("list", { name: "Skills pessoais e de projeto" })).toContainText("ativa");

  // criação manual + otimização (a IA é substituída só na rota do modelo; o algoritmo é o real)
  await sec.getByLabel("Nome da skill").fill("Resumo curto");
  await sec.getByLabel("Gatilhos da skill").fill("resumo, resumir");
  await sec.getByLabel("Instruções da skill").fill("Responda com clareza.");
  await sec.getByRole("button", { name: "Criar skill" }).click();
  await page.route("**/api/turno", async (r) => {
    const m = JSON.parse(r.request().postData() ?? "{}").mensagens as { content: string }[];
    const texto = /melhora instruções/.test(m[0].content) ? "Responda com clareza. Termine sempre com a linha CONCLUSÃO: e o resultado." : /CONCLUSÃO:/.test(m[0].content) ? "ok\nCONCLUSÃO: feito" : "ok";
    await r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ texto }) });
  });
  await sec.getByLabel("Skill a otimizar").selectOption({ label: "Resumo curto" });
  for (const n of ["a", "b", "c"]) {
    await sec.getByLabel("Pedido do caso de teste").fill(`resuma o texto ${n}`);
    await sec.getByLabel("Texto que a resposta deve conter").fill("CONCLUSÃO:");
    await sec.getByRole("button", { name: "Adicionar caso" }).click();
  }
  await sec.getByRole("button", { name: "Otimizar", exact: true }).click();
  await expect(sec.getByRole("status").filter({ hasText: "Melhorou" })).toContainText("0% → 100%", { timeout: 30_000 });
  const prop = sec.getByRole("group", { name: "Proposta para Resumo curto" });
  await expect(prop).toContainText("CONCLUSÃO:");
  // ainda não vale: a instrução salva é a original
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.skills.v1") ?? "[]").find((s: { nome: string }) => s.nome === "Resumo curto").instrucoes)).toBe("Responda com clareza.");
  await prop.getByRole("button", { name: "Aprovar" }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.skills.v1") ?? "[]").find((s: { nome: string }) => s.nome === "Resumo curto").instrucoes)).toContain("CONCLUSÃO:");
  await sec.getByText(/Versões \(2\)/).click();
  await sec.getByRole("button", { name: "Voltar para esta" }).first().click();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.skills.v1") ?? "[]").find((s: { nome: string }) => s.nome === "Resumo curto").instrucoes)).toBe("Responda com clareza.");
});

test("skill pessoal ativa segue junto do pedido ao agente e fica registrada no trace", async ({ page }) => {
  await abrir(page);
  await page.evaluate(() => localStorage.setItem("maximus.skills.v1", JSON.stringify([{ id: "pes-fatura", nome: "Fatura", escopo: "pessoal", estado: "ativa", gatilhos: ["fatura"], instrucoes: "Sempre confira o total da fatura.", versoes: [{ v: 1, instrucoes: "Sempre confira o total da fatura.", quando: 1, motivo: "x" }], agentes: [], origem: "manual", criada: 1, atualizada: 1 }])));
  await page.reload();
  let corpo: Record<string, unknown> = {};
  await page.route("**/api/agente", (r) => { corpo = JSON.parse(r.request().postData() ?? "{}"); return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: JSON.stringify({ t: "fim", texto: "Total conferido.", passos: 0 }) + "\n" }); });
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Vibe Coder/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Agente de código" }).first().click();
  await page.getByLabel("Pedido para o agente").fill("confira a fatura de dezembro");
  await page.locator("button.ask", { hasText: "Executar" }).click();
  await expect(page.getByText("Total conferido.")).toBeVisible();
  expect((corpo.skillsExtras as { id: string }[])[0].id).toBe("pes-fatura");
  await page.waitForTimeout(500);
  const tr = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.traces.v1") ?? "[]"));
  expect(tr[tr.length - 1].skills).toContain("pes-fatura");
});
