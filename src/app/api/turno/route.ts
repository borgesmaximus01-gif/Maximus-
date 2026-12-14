import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { avisoDoErro } from "@/lib/cerebroia";
import { cerebroUnico } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/*
 * Um turno de modelo, sem ferramentas (usado pelo CodeAct e pela otimização de skills): o navegador manda o histórico e recebe o próximo texto.
 * O código NÃO é executado aqui: roda no navegador do dono, no ambiente isolado. Este servidor só conversa com o modelo.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_TURNO) || 40, 20, 120_000);
const Corpo = z.object({
  mensagens: z.array(z.object({ role: z.enum(["system", "user", "assistant"]), content: z.string().max(12_000) }).strict()).min(1).max(20),
}).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Requisição inválida.");
  const un = cerebroUnico(req.headers);
  if (un === "invalido") return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
  if (!un) return falha(503, "A execução assistida precisa de uma IA ligada. Cole uma chave grátis em Conexões → Conselho de IAs.");
  try {
    const texto = await conversarUmaVez(un.key, p.data.mensagens, AbortSignal.timeout(100_000), un.proprio ? 3000 : 1800, 12_000, un.cfg);
    return Response.json({ texto }, { headers: SEM_CACHE });
  } catch (err) {
    return falha(502, avisoDoErro(err));
  }
}
export const GET = soPost();
