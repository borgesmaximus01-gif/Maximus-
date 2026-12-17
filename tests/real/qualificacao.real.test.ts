import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { PROVEDORES, type ProvedorId } from "@/lib/cerebroia";
import { coletar, rotuloDe, type Membro, type Voz } from "@/lib/conselho";
import { INVENTARIO } from "@/lib/nucleo/modelos";
import { ECOSSISTEMA } from "@/lib/nucleo/agentes";
import { TOTAL_AVALIACOES, qualificarAgente, type Registro } from "@/lib/nucleo/qualificacao";

/**
 * QUALIFICAÇÃO COM INFERÊNCIA REAL dos agentes. Só roda com chave (nada simulado). Variáveis:
 *   GROQ_API_KEY | OPENROUTER_API_KEY | NVIDIA_API_KEY | GEMINI_API_KEY   (o primeiro modelo gratuito com chave é usado)
 *   MAXIMUS_QUAL_AGENTES=max,royal,aux01   ou  todos   (padrão: max)
 *   MAXIMUS_QUAL_AMOSTRA=20   questões por rodada (padrão 20). 200 = rodada completa. Menos de 200 NUNCA aprova: fica "parcial".
 *   MAXIMUS_QUAL_RODADAS=1,2,3 (padrão 1)   MAXIMUS_QUAL_SALT=...  (sal do gabarito, para provas privadas)
 * A qualificação completa são 31.800 chamadas: no plano grátis isso leva dias e respeita os limites do provedor (pausa entre chamadas).
 */
const CHAVES: Partial<Record<ProvedorId, string | undefined>> = { groq: process.env.GROQ_API_KEY, openrouter: process.env.OPENROUTER_API_KEY, nvidia: process.env.NVIDIA_API_KEY, gemini: process.env.GEMINI_API_KEY };
const escolhido = INVENTARIO.find((p) => !p.pago && CHAVES[p.prov]);

describe.skipIf(!escolhido)("qualificação real dos agentes", () => {
  it("roda as rodadas pedidas e grava o registro (aprovado só com rodada completa)", { timeout: 6 * 3600_000 }, async () => {
    const p = escolhido!;
    const m: Membro = { p: p.prov, m: p.id };
    const voz: Voz = { rotulo: rotuloDe(m.p, m.m), key: CHAVES[m.p]!, cfg: { base: PROVEDORES[m.p].base, model: m.m }, membro: m };
    const pedido = (process.env.MAXIMUS_QUAL_AGENTES ?? "max").split(",").map((x) => x.trim()).filter(Boolean);
    const ids = pedido.includes("todos") ? ECOSSISTEMA.map((f) => f.id) : pedido;
    const amostra = Math.max(1, Math.min(200, Number(process.env.MAXIMUS_QUAL_AMOSTRA ?? 20)));
    const rodadas = (process.env.MAXIMUS_QUAL_RODADAS ?? "1").split(",").map(Number).filter((n) => n >= 1 && n <= 3);
    const registros: Registro[] = [];
    for (const id of ids) {
      registros.push(await qualificarAgente(id, (sistema, q, sinal) => coletar(voz, [{ role: "system", content: sistema }, { role: "user", content: q }], sinal ?? AbortSignal.timeout(90_000), 400, 90_000), { modelo: `${p.prov}/${p.id}`, amostra, rodadas, concorrencia: 1, pausaMs: 2500 }));
    }
    mkdirSync("relatorios", { recursive: true });
    const arq = `relatorios/qualificacao-${new Date().toISOString().slice(0, 10)}.json`;
    writeFileSync(arq, JSON.stringify({ meta: { modelo: `${p.prov}/${p.id}`, amostra, rodadas, totalCompleto: TOTAL_AVALIACOES, aviso: "amostra < 200 ou rodadas < 3 não qualifica; banco gerado por máquina, sem avaliador independente de domínio" }, registros }, null, 2));
    expect(registros.length).toBeGreaterThan(0);
  });
});
