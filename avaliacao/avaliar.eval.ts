import "./env";
import { mkdirSync, writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { conselhoDoAmbiente, mensagensSintese, reunirVozes, type Voz } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { BATERIA_AMPLA, perguntaAmpla, pontuar, type Placar } from "@/lib/bateriaAmpla";

/**
 * Mede de verdade: cada modelo configurado nas variáveis de ambiente responde às 36 questões da bateria ampla,
 * sozinho e, havendo 2+ modelos, também como conselho (vozes + juiz). Só grava números que vieram de respostas reais.
 * Sem nenhuma chave, nada é medido e NENHUM resultado é escrito.
 *
 *   GROQ_API_KEY=... OPENROUTER_API_KEY=... npm run avaliar
 */
const SISTEMA = "Você é um especialista rigoroso. Resolva passo a passo, confira o resultado e termine com a linha RESPOSTA: <valor curto>.";
const amb = conselhoDoAmbiente();

async function perguntar(v: Voz, texto: string): Promise<string | undefined> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 120_000);
  try {
    return await conversarUmaVez(v.key, [{ role: "system", content: SISTEMA }, { role: "user", content: texto }], c.signal, 6000, 6000, v.cfg);
  } catch {
    return undefined; // falha do provedor conta como erro, e é contada à parte abaixo
  } finally {
    clearTimeout(t);
  }
}

async function emLotes<T>(itens: T[], n: number, f: (x: T) => Promise<void>) {
  for (let i = 0; i < itens.length; i += n) await Promise.all(itens.slice(i, i + n).map(f));
}

describe.skipIf(!amb)("avaliação real da bateria ampla", () => {
  it("mede cada modelo e o conselho", async () => {
    const placares: (Placar & { semResposta: number })[] = [];
    for (const v of amb!.vozes) {
      const respostas: Record<string, string | undefined> = {};
      await emLotes(BATERIA_AMPLA, 3, async (x) => {
        respostas[x.id] = await perguntar(v, perguntaAmpla(x));
      });
      placares.push({ ...pontuar(v.rotulo, respostas), semResposta: Object.values(respostas).filter((r) => r === undefined).length });
    }
    if (amb!.vozes.length > 1) {
      const respostas: Record<string, string | undefined> = {};
      await emLotes(BATERIA_AMPLA, 2, async (x) => {
        const base = [{ role: "system" as const, content: SISTEMA }, { role: "user" as const, content: perguntaAmpla(x) }];
        const c = new AbortController();
        try {
          const r = await reunirVozes(amb!, base, c.signal, 6000, undefined, 90_000);
          if (!r.respostas.length) return;
          respostas[x.id] = r.respostas.length === 1 ? r.respostas[0].texto : await conversarUmaVez(amb!.juiz.key, mensagensSintese(base, r.respostas), c.signal, 6000, 6000, amb!.juiz.cfg);
        } catch {
          /* conta como erro */
        }
      });
      placares.push({ ...pontuar("CONSELHO (vozes + juiz)", respostas), semResposta: Object.values(respostas).filter((r) => r === undefined).length });
    }
    const data = new Date().toISOString().slice(0, 10);
    mkdirSync("avaliacao/resultados", { recursive: true });
    writeFileSync(`avaliacao/resultados/${data}.json`, JSON.stringify({ data, questoes: BATERIA_AMPLA.length, placares }, null, 2));
    const md = [`# Avaliação ${data}`, "", `Bateria ampla, ${BATERIA_AMPLA.length} questões. Respostas conferidas por máquina; falha do provedor conta como erro.`, "", "| Modelo | Acertos | % | Sem resposta |", "|---|---|---|---|", ...placares.map((p) => `| ${p.rotulo} | ${p.acertos}/${p.total} | ${Math.round((100 * p.acertos) / p.total)}% | ${p.semResposta} |`)].join("\n");
    writeFileSync(`avaliacao/resultados/${data}.md`, md + "\n");
    console.log(md);
  });
});
