import { mkdirSync, writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { BATERIA_COGNITIVA } from "@/lib/cognicao/avaliacao";
import { executarBateria, relatorioMarkdown, resumir } from "@/lib/cognicao/avaliacao/executar";
import { SUJEITOS } from "@/lib/cognicao/sujeitos";

/**
 * Roda a bateria de 120 cenários contra cada sujeito (linha de base e camadas novas) e grava o comparativo.
 * Mede o HARNESS (as camadas que controlam os modelos), de forma determinística e sem rede: não mede a qualidade de nenhum modelo.
 *   npm run avaliar:cognicao
 */
describe("bateria cognitiva", () => {
  it("compara os sujeitos", async () => {
    const relatorios = [];
    const detalhes: Record<string, unknown> = {};
    for (const s of SUJEITOS) {
      const r = await executarBateria(s, BATERIA_COGNITIVA);
      relatorios.push(resumir(s.nome, r));
      detalhes[s.nome] = r.map((x) => ({ id: x.id, categoria: x.categoria, correto: x.correto, ausente: x.ausente, inconsistente: x.inconsistente, evidencia: x.execucoes[0]?.evidencias[0] }));
    }
    const data = new Date().toISOString().slice(0, 10);
    mkdirSync("avaliacao/resultados", { recursive: true });
    writeFileSync(`avaliacao/resultados/cognitiva-${data}.json`, JSON.stringify({ data, cenarios: BATERIA_COGNITIVA.length, relatorios, detalhes }, null, 2));
    writeFileSync(`avaliacao/resultados/cognitiva-${data}.md`, relatorioMarkdown(relatorios) + "\n");
    console.log("\n" + relatorioMarkdown(relatorios));
  });
});
