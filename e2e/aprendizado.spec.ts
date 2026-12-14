import { expect, test } from "@playwright/test";
import { abrir } from "./ajuda";

/** Testes funcionais 8 e 9: os traces são gravados (com a queda do modelo) e voltam como competência na próxima requisição. */
test("o trace da resposta é gravado e a competência aprendida segue na requisição seguinte", async ({ page }) => {
  await abrir(page);
  const corpos: Record<string, unknown>[] = [];
  await page.route("**/api/chat/stream", (r) => {
    try { corpos.push(JSON.parse(r.request().postData() ?? "{}")); } catch { /* ignora */ }
    const fim = { t: "fim", text: "Aqui está uma função de ordenação em Python, completa e testada.", source: "llm", modelos: ["groq · openai/gpt-oss-20b"], tarefa: "código", trocas: [{ de: "openrouter · qwen/qwen3-coder:free", para: "groq · openai/gpt-oss-20b", motivo: "429" }] };
    return r.fulfill({ status: 200, contentType: "application/x-ndjson", body: JSON.stringify(fim) + "\n" });
  });
  const enviar = async (texto: string) => {
    await page.getByLabel("Comando ou mensagem").fill(texto);
    await page.getByRole("button", { name: "Enviar" }).click();
    await expect(page.locator(".msg.user").last()).toContainText(texto.slice(0, 20));
    await expect(page.locator(".msg").last()).toContainText("função de ordenação", { timeout: 10_000 });
    await page.waitForTimeout(800);
  };
  await enviar("escreva uma função em python que ordene uma lista de números");
  const t1 = await page.evaluate(() => JSON.parse(localStorage.getItem("maximus.traces.v1") ?? "[]"));
  expect(t1).toHaveLength(1);
  expect(t1[0]).toMatchObject({ origem: "chat", tarefa: "codigo", modelos: ["groq · openai/gpt-oss-20b"], caiu: ["openrouter · qwen/qwen3-coder:free"] });
  expect(corpos[0].competencia).toBeUndefined(); // ainda não havia o que aprender

  await enviar("escreva outra função em python que inverta uma lista de textos");
  const c = corpos[1].competencia as Record<string, Record<string, { ok: number; n: number }>>;
  expect(c["openai/gpt-oss-20b"].codigo).toMatchObject({ ok: 1, n: 1 });
  expect(c["qwen/qwen3-coder:free"].codigo).toMatchObject({ ok: 0, n: 1 });
});
