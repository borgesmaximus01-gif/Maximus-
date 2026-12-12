import { mkdirSync, writeFileSync } from "node:fs";
import { describe, it } from "vitest";
import { conselhoDoAmbiente, type Voz } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { comAmostragem, PERFIS_PADRAO, type Amostragem } from "@/lib/parametros";
import { BATERIA_AMPLA, perguntaAmpla, pontuar } from "@/lib/bateriaAmpla";

/**
 * Varre temperatura e top_p de UM modelo (o juiz do ambiente, ou MAXIMUS_SWEEP_MODELO="provedor|modelo") na bateria ampla
 * e grava o resultado. Só mede o que a bateria cobre: contas e lógica (36 questões conferidas por máquina).
 * Código, texto criativo e conversa NÃO têm bateria automática; esses perfis continuam "padrão" e é dito isso.
 * Com 36 questões a diferença entre dois ajustes é ruído, então só se SUGERE trocar o padrão se o melhor ganhar por
 * MARGEM (3 questões ou mais). Nada é aplicado sozinho: o resultado vai para avaliacao/resultados/ e quem decide copia
 * os números para src/lib/perfis-medidos.json. Sem chave, nada roda e nada é escrito.
 *
 *   GROQ_API_KEY=... npm run avaliar:parametros
 *   MAXIMUS_SWEEP_REPETICOES=2  (padrão 1)  MAXIMUS_SWEEP_TEMPS=0.1,0.4,0.7  MAXIMUS_SWEEP_TOPP=0.9,1
 */
const SISTEMA = "Você é um especialista rigoroso. Resolva passo a passo, confira o resultado e termine com a linha RESPOSTA: <valor curto>.";
const MARGEM = 3;
const lista = (v: string | undefined, d: number[]) => (v ? v.split(",").map(Number).filter((n) => Number.isFinite(n)) : d);
const amb = conselhoDoAmbiente();
const alvo: Voz | undefined = (() => {
  if (!amb) return undefined;
  const pedido = process.env.MAXIMUS_SWEEP_MODELO;
  if (pedido) {
    const [p, m] = pedido.split("|");
    return [amb.juiz, ...amb.vozes].find((v) => v.p === p && v.m === m);
  }
  return amb.juiz;
})();

describe.skipIf(!alvo)("varredura real de parâmetros (contas e lógica)", () => {
  it("mede cada combinação e sugere só com margem", async () => {
    const v = alvo!;
    const temps = lista(process.env.MAXIMUS_SWEEP_TEMPS, [0.1, 0.4, 0.7]);
    const topps = lista(process.env.MAXIMUS_SWEEP_TOPP, [0.95]);
    const reps = Number(process.env.MAXIMUS_SWEEP_REPETICOES ?? 1);
    const padrao = PERFIS_PADRAO.matematica.voz;
    const combos: Amostragem[] = [padrao, ...temps.flatMap((temperature) => topps.map((top_p) => ({ temperature, top_p })))].filter(
      (c, i, a) => a.findIndex((x) => x.temperature === c.temperature && x.top_p === c.top_p) === i,
    );
    const linhas: { combo: Amostragem; acertos: number; total: number; semResposta: number }[] = [];
    for (const combo of combos) {
      let acertos = 0, total = 0, sem = 0;
      for (let r = 0; r < reps; r++) {
        const respostas: Record<string, string | undefined> = {};
        for (let i = 0; i < BATERIA_AMPLA.length; i += 3) {
          await Promise.all(
            BATERIA_AMPLA.slice(i, i + 3).map(async (x) => {
              const c = new AbortController();
              const t = setTimeout(() => c.abort(), 120_000);
              try {
                respostas[x.id] = await conversarUmaVez(v.key, [{ role: "system", content: SISTEMA }, { role: "user", content: perguntaAmpla(x) }], c.signal, 6000, 6000, comAmostragem(v.cfg, combo));
              } catch {
                respostas[x.id] = undefined;
              } finally {
                clearTimeout(t);
              }
            }),
          );
        }
        const p = pontuar(v.rotulo, respostas);
        acertos += p.acertos;
        total += p.total;
        sem += Object.values(respostas).filter((x) => x === undefined).length;
      }
      linhas.push({ combo, acertos, total, semResposta: sem });
    }
    const base = linhas[0];
    const melhor = [...linhas].sort((a, b) => b.acertos - a.acertos)[0];
    // se muitas chamadas falharam, o número não vale: não sugere nada
    const confiavel = linhas.every((l) => l.semResposta <= l.total * 0.1);
    const sugerir = confiavel && melhor !== base && melhor.acertos - base.acertos >= MARGEM;
    const data = new Date().toISOString().slice(0, 10);
    mkdirSync("avaliacao/resultados", { recursive: true });
    const saida = { data, modelo: `${v.p} · ${v.m}`, tarefa: "matematica", questoes: BATERIA_AMPLA.length, repeticoes: reps, linhas, margem: MARGEM, confiavel, sugestao: sugerir ? melhor.combo : null };
    writeFileSync(`avaliacao/resultados/parametros-${data}.json`, JSON.stringify(saida, null, 2));
    const md = [
      `# Varredura de parâmetros ${data}`,
      "",
      `Modelo: ${saida.modelo}. Tarefa medida: contas e lógica (${BATERIA_AMPLA.length} questões × ${reps} repetição(ões)). As outras tarefas não têm bateria automática e seguem no padrão.`,
      "",
      "| temperature | top_p | acertos | sem resposta |",
      "|---|---|---|---|",
      ...linhas.map((l) => `| ${l.combo.temperature} | ${l.combo.top_p} | ${l.acertos}/${l.total} | ${l.semResposta} |`),
      "",
      !confiavel ? "Resultado NÃO confiável: mais de 10% das chamadas falharam (limite grátis ou provedor fora do ar). Nada é sugerido." : sugerir ? `Sugestão: temperature ${melhor.combo.temperature}, top_p ${melhor.combo.top_p} (ganha ${melhor.acertos - base.acertos} questões do padrão, margem mínima ${MARGEM}).` : `Sem sugestão: nenhuma combinação superou o padrão por ${MARGEM} questões ou mais; a diferença cabe no ruído.`,
    ].join("\n");
    writeFileSync(`avaliacao/resultados/parametros-${data}.md`, md + "\n");
    console.log(md);
  });
});
