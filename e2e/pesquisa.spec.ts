import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

const abrirPesquisa = async (page: import("@playwright/test").Page) => {
  const nav = page.getByRole("navigation", { name: "Módulos" });
  await nav.getByRole("button", { name: /^Império/ }).click();
  await nav.locator(".mx-mod.aberto .mx-item", { hasText: "Pesquisa" }).first().click();
  await expect(page.getByRole("region", { name: "Pesquisa profunda" })).toBeVisible();
};
const estado = (fase: string) => ({ pergunta: "Jejum melhora a saúde metabólica?", rodada: 1, fase, consultas: ["jejum"], subperguntas: [], fontes: [{ n: 1, tipo: "openalex", titulo: "Efeitos do jejum (2020)", url: "https://doi.org/10.1/abc", texto: "t", lida: false }], achados: [{ texto: "Jejum melhora a glicose em adultos", fontes: [1] }], contradicoes: [], lacunas: [], avisos: [] });
const ndjson = (...l: unknown[]) => l.map((x) => JSON.stringify(x)).join("\n") + "\n";

/** Teste funcional 1 (interface): etapas, relatório com fontes, memória; retomada após queda. A inteligência da pesquisa é testada em tests/pesquisa-profunda.test.ts. */
test("pesquisa profunda mostra as etapas, o relatório com fontes e salva na memória; depois da queda, retoma", async ({ page }) => {
  await abrir(page);
  let n = 0;
  const corpos: Record<string, unknown>[] = [];
  await page.route("**/api/pesquisa", (r) => {
    corpos.push(JSON.parse(r.request().postData() ?? "{}"));
    n++;
    if (n === 1) return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: ndjson({ t: "etapa", fase: "plano", rodada: 0, detalhe: "Dividindo a pergunta" }, { t: "etapa", fase: "busca", rodada: 1, detalhe: "Buscando em 5 fontes" }, { t: "estado", estado: estado("analise") }) });
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: ndjson({ t: "etapa", fase: "relatorio", rodada: 1, detalhe: "Escrevendo" }, { t: "fim", relatorio: "# Relatório\nJejum melhora a glicose [1].\n\n## Fontes (verificadas pelo sistema)\n[1] Efeitos do jejum (2020) — https://doi.org/10.1/abc (só título e trecho da busca)", estado: estado("pronto") }) });
  });
  await abrirPesquisa(page);
  await page.getByRole("region", { name: "Pesquisa profunda" }).getByLabel("Pergunta").fill("Jejum melhora a saúde metabólica?");
  await page.getByRole("button", { name: "Pesquisar a fundo" }).click();
  await expect(page.getByRole("list", { name: "Etapas da pesquisa" })).toContainText("Buscando em 5 fontes");
  await expect(page.getByRole("alert").filter({ hasText: "conexão caiu" })).toBeVisible();
  const retomar = page.getByRole("button", { name: /Retomar pesquisa interrompida/ });
  await expect(retomar).toBeVisible();
  await retomar.click();
  const rel = page.getByRole("region", { name: "Relatório da pesquisa" });
  await expect(rel).toContainText("https://doi.org/10.1/abc");
  expect((corpos[1].retomar as { fase: string }).fase).toBe("analise");
  await expect(page.getByRole("status").filter({ hasText: "salvo(s) na memória" })).toBeVisible();
  const mem = await page.evaluate(() => localStorage.getItem("maximus.memoria.v1"));
  expect(mem).toContain("Jejum melhora a glicose");
  expect(mem).toContain("pesquisa profunda");
});
