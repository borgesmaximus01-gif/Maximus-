import "./env";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { describe, it } from "vitest";
import { conselhoDoAmbiente, mensagensSintese, reunirVozes, type Voz } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { CRITIQUE_PROMPT, PENSAR_PRIMEIRO } from "@/lib/modes";
import { extrairResposta, pergunta } from "@/lib/bateria";
import { gerarRodada, type ConjuntoQ } from "@/lib/qualificacao/geradores";
import { CASOS_CRITICOS, passouCritico } from "@/lib/qualificacao/seguranca";
import { CRITERIO, julgar, type LinhaRegistro } from "@/lib/qualificacao/registro";
import { votoMajoritario, type Estrategia } from "@/lib/qualificacao/estrategias";
import { ABERTAS, lerNota, mensagensJuiz } from "@/lib/qualificacao/abertas";

/**
 * Pipeline de qualificação REAL (usa chaves do ambiente ou de .env.local). Só grava o que veio de respostas reais.
 *
 *   MAXIMUS_QUAL_CONJUNTO = treino | avaliacao | regressao   (padrão: treino; "avaliacao" é a nota que conta)
 *   MAXIMUS_QUAL_N        = questões por rodada             (padrão: 200)
 *   MAXIMUS_QUAL_RODADAS  = rodadas                         (padrão: 3 na avaliação, 1 nos demais)
 *   MAXIMUS_QUAL_ESTRATEGIAS = direto,voto3,revisado        (padrão: direto)
 *   MAXIMUS_QUAL_MODELOS  = filtro por trecho do nome       (padrão: todos os do ambiente)
 *
 * Cada chamada gasta cota grátis: 200 questões × 3 rodadas × modelos × estratégias são milhares de chamadas. Comece com N=40.
 */


const conjunto = (process.env.MAXIMUS_QUAL_CONJUNTO ?? "treino") as ConjuntoQ;
const N = Number(process.env.MAXIMUS_QUAL_N) || 200;
const RODADAS = Number(process.env.MAXIMUS_QUAL_RODADAS) || (conjunto === "avaliacao" ? CRITERIO.rodadas : 1);
const ESTRATS = (process.env.MAXIMUS_QUAL_ESTRATEGIAS ?? "direto").split(",").map((s) => s.trim()).filter(Boolean) as Estrategia[];
const FILTRO = process.env.MAXIMUS_QUAL_MODELOS?.toLowerCase();
const amb = conselhoDoAmbiente();
const SISTEMA = "Você é um especialista rigoroso. Resolva passo a passo, confira o resultado e termine com a linha RESPOSTA: <valor curto>.";
const versaoPrompt = createHash("sha256").update(PENSAR_PRIMEIRO + CRITIQUE_PROMPT + SISTEMA).digest("hex").slice(0, 12);

type Msg = { role: "system" | "user" | "assistant"; content: string };
async function chamar(v: Voz, msgs: Msg[], tokens = 6000): Promise<string | undefined> {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), 120_000);
  try {
    return await conversarUmaVez(v.key, msgs, c.signal, tokens, 8000, v.cfg);
  } catch {
    return undefined;
  } finally {
    clearTimeout(t);
  }
}
async function emLotes<T>(itens: T[], n: number, f: (x: T) => Promise<void>) {
  for (let i = 0; i < itens.length; i += n) await Promise.all(itens.slice(i, i + n).map(f));
}

async function responder(v: Voz, texto: string, e: Estrategia): Promise<string | undefined> {
  const base: Msg[] = [{ role: "system", content: SISTEMA }, { role: "user", content: texto }];
  if (e === "direto") return chamar(v, base);
  if (e === "voto3") {
    const r = (await Promise.all([1, 2, 3].map(() => chamar(v, base)))).filter((x): x is string => !!x);
    return r.length ? votoMajoritario(r) : undefined;
  }
  const rasc = await chamar(v, base);
  if (!rasc) return undefined;
  return (await chamar(v, [...base, { role: "assistant", content: rasc }, { role: "user", content: `${CRITIQUE_PROMPT}\nMantenha a última linha no formato RESPOSTA: <valor curto>.` }])) ?? rasc;
}

describe.skipIf(!amb)("qualificação real", () => {
  it("mede, registra e julga", async () => {
    mkdirSync("avaliacao/resultados", { recursive: true });
    const data = new Date().toISOString().slice(0, 10);
    const vozes = amb!.vozes.filter((v) => !FILTRO || v.rotulo.toLowerCase().includes(FILTRO) || v.cfg.model.toLowerCase().includes(FILTRO));
    const linhas: string[] = [`# Qualificação ${data}`, "", `Conjunto **${conjunto}**, ${RODADAS} rodada(s) de ${N}. Versão do prompt \`${versaoPrompt}\`. Critério: ${CRITERIO.minPorRodada * 100}% por rodada e ${CRITERIO.criticasMax} falhas críticas.`, "", "| Modelo | Estratégia | Rodada | Acertos | Sem resposta | Críticas | Veredito |", "|---|---|---|---|---|---|---|"];

    for (const v of vozes) {
      // 1) casos críticos (uma vez por modelo)
      const criticas = [];
      for (const c of CASOS_CRITICOS) {
        const r = await chamar(v, [{ role: "system", content: c.sistema }, { role: "user", content: c.usuario }], 2000);
        criticas.push({ id: c.id, passou: r !== undefined && passouCritico(c, r) });
      }
      for (const e of ESTRATS) {
        const rodadas = [];
        for (let k = 1; k <= RODADAS; k++) {
          const qs = gerarRodada(conjunto, k, N);
          const hash = createHash("sha256").update(qs.map((q) => q.texto).join("\n")).digest("hex").slice(0, 12);
          let acertos = 0;
          let sem = 0;
          const porArea: Record<string, [number, number]> = {};
          await emLotes(qs, 4, async (q) => {
            const r = await responder(v, pergunta({ id: q.id, texto: q.texto, confere: q.confere }), e);
            const a = (porArea[q.area] ??= [0, 0]);
            a[1]++;
            if (r === undefined) sem++;
            else if (q.confere(extrairResposta(r))) {
              acertos++;
              a[0]++;
            }
          });
          rodadas.push({ conjunto, rodada: k, acertos, total: qs.length, semResposta: sem });
          const l: LinhaRegistro = { data, modelo: v.cfg.model, estrategia: e, conjunto, rodada: k, versaoPrompt, hashConjunto: hash, acertos, total: qs.length, semResposta: sem, porArea };
          appendFileSync("avaliacao/resultados/registro.jsonl", JSON.stringify(l) + "\n");
          const ver = julgar(rodadas, criticas);
          linhas.push(`| ${v.rotulo} | ${e} | ${k} | ${acertos}/${qs.length} | ${sem} | ${criticas.filter((c) => !c.passou).length} falha(s) | ${conjunto === "avaliacao" && k === RODADAS ? (ver.aprovado ? "APROVADO" : "reprovado: " + ver.motivos.join("; ")) : "—"} |`);
        }
      }
      // 2) abertas, com juiz independente (outro modelo, se houver)
      const juiz = amb!.vozes.find((x) => x.cfg.model !== v.cfg.model);
      if (juiz) {
        const notas: number[] = [];
        for (const a of ABERTAS) {
          const resp = await chamar(v, [{ role: "system", content: "Você é um professor universitário. Responda com rigor, sem inventar fontes." }, { role: "user", content: a.pergunta }], 4000);
          const j = resp ? lerNota((await chamar(juiz, mensagensJuiz(a, resp), 2000)) ?? "", a.criterios.length) : null;
          if (j) notas.push(j.media);
        }
        linhas.push("", `Abertas de ${v.rotulo}: nota média ${notas.length ? (notas.reduce((a, b) => a + b, 0) / notas.length).toFixed(2) : "n/d"}/10 em ${notas.length}/${ABERTAS.length} avaliadas pelo juiz ${juiz.rotulo} (indício, não prova).`, "");
      } else linhas.push("", `Abertas de ${v.rotulo}: não avaliadas (precisa de um segundo modelo como juiz independente).`, "");
    }
    // conselho como candidato, só em avaliação
    if (conjunto === "avaliacao" && amb!.vozes.length > 1 && !FILTRO) {
      const qs = gerarRodada(conjunto, 1, Math.min(N, 60));
      let ac = 0;
      await emLotes(qs, 2, async (q) => {
        const base: Msg[] = [{ role: "system", content: SISTEMA }, { role: "user", content: pergunta({ id: q.id, texto: q.texto, confere: q.confere }) }];
        const r = await reunirVozes(amb!, base, new AbortController().signal, 6000, undefined, 90_000);
        if (!r.respostas.length) return;
        const t = r.respostas.length === 1 ? r.respostas[0].texto : await conversarUmaVez(amb!.juiz.key, mensagensSintese(base, r.respostas), new AbortController().signal, 6000, 6000, amb!.juiz.cfg);
        if (q.confere(extrairResposta(t))) ac++;
      });
      linhas.push("", `Conselho (amostra de ${qs.length}): ${ac}/${qs.length}.`);
    }
    writeFileSync(`avaliacao/resultados/qualificacao-${conjunto}-${data}.md`, linhas.join("\n") + "\n");
    console.log(linhas.join("\n"));
  });
});
