import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { avisoDoErro } from "@/lib/cerebroia";
import { cerebroUnico } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { lerPagina } from "@/lib/web/leitor";
import { Estado, pesquisaProfunda, type Evento } from "@/lib/pesquisa/profunda";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/*
 * Pesquisa profunda (NDJSON, uma linha por evento): {"t":"etapa",…} {"t":"estado","estado":{…}} {"t":"fim","relatorio":"…","estado":{…}} ou {"t":"erro","erro":"…"}.
 * Precisa de uma IA configurada; sem ela avisa e não inventa nada. Para retomar uma pesquisa interrompida, mande de volta o último "estado".
 * Os documentos locais vêm do navegador do dono e entram como dado, nunca como instrução.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_PESQUISA) || 3, 20, 400_000);
const Corpo = z.object({
  pergunta: z.string().trim().min(5).max(500),
  locais: z.array(z.object({ titulo: z.string().trim().min(1).max(120), texto: z.string().max(1500) }).strict()).max(6).optional(),
  retomar: Estado.optional(),
  rodadas: z.number().int().min(1).max(4).optional(),
}).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Requisição inválida.");
  const un = cerebroUnico(req.headers);
  if (un === "invalido") return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
  if (!un) return falha(503, "A pesquisa profunda precisa de uma IA ligada. Cole uma chave grátis em Conexões → Conselho de IAs (ou configure a chave do servidor).");
  const enc = new TextEncoder();
  const ctrl = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    cancel() { ctrl.abort(); },
    async start(ctl) {
      const emit = (ev: Evento | { t: "erro"; erro: string }) => { try { ctl.enqueue(enc.encode(JSON.stringify(ev) + "\n")); } catch { /* conexão fechada */ } };
      const timer = setTimeout(() => ctrl.abort(), 280_000);
      try {
        await pesquisaProfunda(p.data.pergunta, {
          llm: (m) => conversarUmaVez(un.key, m, ctrl.signal, un.proprio ? 3500 : 1800, 12_000, un.cfg),
          ler: async (url) => { const pg = await lerPagina(url); return { titulo: pg.titulo, texto: pg.texto }; },
          locais: p.data.locais,
          emit,
          sinal: ctrl.signal,
          maxRodadas: p.data.rodadas,
        }, p.data.retomar);
      } catch (err) {
        emit({ t: "erro", erro: ctrl.signal.aborted ? "A pesquisa demorou demais ou foi cancelada. O último estado salvo permite retomar." : avisoDoErro(err) });
      } finally {
        clearTimeout(timer);
        try { ctl.close(); } catch { /* já fechado */ }
      }
    },
  });
  return new Response(stream, { headers: { ...SEM_CACHE, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}
export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
