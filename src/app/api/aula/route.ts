import { NextResponse } from "next/server";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { cerebroUnico, conselhoDosCabecalhos } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { PedidoAula, lerAula, lerRespostas, mensagensAula, mensagensVerificacao, verificar } from "@/lib/aulaUni";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/**
 * Aula de nível universitário: { tema, disciplina, nivel } -> { aula, modelo, revisor }.
 * 1) o professor (juiz do conselho ou modelo único) escreve a aula em JSON; 2) OUTRO modelo, se houver, resolve os exercícios
 * sem ver o gabarito, e o que divergir é descartado. Sem IA configurada, 503: não existe aula gerada sem modelo de linguagem.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_AULA) || 4, 40, 4_000);

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = PedidoAula.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido inválido.");

  const un = cerebroUnico(req.headers);
  if (un === "invalido") return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
  if (!un) return falha(503, "A IA não está configurada: sem um modelo de linguagem não há aula gerada. Use as aulas prontas, ou configure em Conexões → Conselho de IAs (ou ponha uma chave grátis nas variáveis do servidor).");

  const cons = conselhoDosCabecalhos(req.headers);
  const conselho = cons && cons !== "invalido" ? cons : null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 110_000);
  try {
    // Até duas tentativas para a aula (JSON malformado acontece); depois disso, falha com franqueza.
    let aula = null;
    let texto = "";
    for (let n = 0; n < 2 && !aula; n++) {
      texto = await conversarUmaVez(un.key, mensagensAula(p.data), ctrl.signal, 7000, 40_000, un.cfg);
      aula = lerAula(texto);
    }
    if (!aula) return falha(502, "O modelo não devolveu uma aula no formato esperado. Tente de novo ou troque de modelo.");

    // Verificador independente: de preferência um modelo diferente do professor.
    const outro = conselho?.vozes.find((v) => v.cfg.model !== un.cfg.model);
    const revisor = outro ?? { key: un.key, cfg: un.cfg, rotulo: "mesmo modelo, segunda leitura" };
    let resolvido: (number | null)[] | null = null;
    if (aula.exercicios.length) {
      try {
        const r = await conversarUmaVez(revisor.key, mensagensVerificacao(aula.exercicios), ctrl.signal, 5000, 4000, revisor.cfg);
        const lido = lerRespostas(r, aula.exercicios.length);
        resolvido = lido.some((x) => x !== null) ? lido : null;
      } catch {
        resolvido = null;
      }
    }
    const final = verificar(aula, resolvido);
    return NextResponse.json({ aula: final, modelo: un.cfg.model, revisor: resolvido === null ? null : outro ? revisor.rotulo : "mesmo modelo, segunda leitura" }, { headers: SEM_CACHE });
  } catch {
    return falha(502, "A IA não respondeu agora. Tente de novo em instantes.");
  } finally {
    clearTimeout(timer);
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
