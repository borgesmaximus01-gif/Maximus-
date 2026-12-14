import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { avisoDoErro } from "@/lib/cerebroia";
import { cerebroUnico } from "@/lib/conselho";
import { conversarUmaVez } from "@/lib/llmstream";
import { executarAgente, type Evento } from "@/lib/agente/motor";
import { SKILLS, escolherSkills } from "@/lib/agente/skills";
import { avaliarRisco } from "@/lib/skills/catalogo";
import { identidade, perfilDe } from "@/lib/agente/especialistas";
import { AGENT_IDS } from "@/lib/agents";
import { AUXILIAR_IDS } from "@/lib/auxiliares";
import { ContextoProjeto, blocoDoProjeto } from "@/lib/extensoes/projetos";
import { blocoDeMemoria } from "@/lib/memoriaInteligente";
import { Ganchos } from "@/lib/extensoes/ganchos";
import { Servidor, chamarFerramenta, urlPermitida } from "@/lib/extensoes/mcp";
import { postarJson } from "@/lib/web/postarJson";
import type { Ferramenta } from "@/lib/agente/ferramentas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

/*
 * Agente com ferramentas (NDJSON, uma linha JSON por evento):
 *   {"t":"passo","n":1,"ferramenta":"buscar_web","args":{…},"pensamento":"…"}   o Max vai chamar uma ferramenta
 *   {"t":"obs","n":1,"ferramenta":"…","ok":true,"texto":"…"}                     o que a ferramenta devolveu (cortado)
 *   {"t":"fim","texto":"…","passos":2,"parou"?:"limite"|"repeticao"}             sempre o último evento
 *   {"t":"erro","erro":"…"}                                                       falha do modelo (aviso sem chave)
 * Precisa de uma IA configurada (conselho ou cérebro do usuário, ou chave do servidor). Sem ela não inventa resposta: avisa.
 * As ferramentas só leem e calculam (ver src/lib/agente/ferramentas.ts). MAXIMUS_WEB=0 desliga as que usam a rede.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_AGENTE) || 6, 60, 320_000);

const Arq = z.object({ caminho: z.string().trim().min(1).max(200), fonte: z.string().max(80_000) }).strict();
const Corpo = z
  .object({
    pedido: z.string().trim().min(2).max(4000),
    agente: z.enum([...AGENT_IDS, ...AUXILIAR_IDS] as [string, ...string[]]).optional(),
    skill: z.enum(SKILLS.map((s) => s.id) as [string, ...string[]]).optional(),
    /** skills pessoais/de projeto já escolhidas no navegador (instruções de método, revisadas pelo dono) */
    skillsExtras: z.array(z.object({ id: z.string().max(60), nome: z.string().max(60), instrucoes: z.string().max(2000) }).strict()).max(3).optional(),
    arquivos: z.array(Arq).max(30).optional(),
    ganchos: Ganchos.optional(),
    mcp: z.array(Servidor).max(5).optional(),
    projeto: ContextoProjeto.optional(),
    /** memória do Max recuperada no navegador: dado, nunca instrução */
    memoria: z.array(z.object({ titulo: z.string().min(1).max(80), trecho: z.string().min(1).max(420) }).strict()).max(6).optional(),
    historico: z.array(z.object({ role: z.enum(["user", "assistant"]), content: z.string().max(4000) }).strict()).max(10).optional(),
  })
  .strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Requisição inválida.");
  const { pedido, skill: skillManual, agente = "max", arquivos = [], historico = [], ganchos, mcp = [], projeto, memoria = [], skillsExtras = [] } = p.data;
  const servidores = mcp.filter((s) => urlPermitida(s.url));
  // Só ferramentas MCP autorizadas pelo dono; aqui não há como pedir confirmação, então só passam as que declaram somente leitura.
  const extras: Ferramenta[] = servidores.length
    ? [{
        nome: "mcp_chamar",
        descricao: `Chama uma ferramenta de um servidor MCP autorizado pelo dono (só leitura). Servidores: ${servidores.map((s) => `${s.id} [${s.ferramentas.join(", ")}]`).join("; ")}.`,
        args: '{"servidor": "id", "ferramenta": "nome", "args": { ... }}',
        rede: true,
        executar: async (a) => {
          const s = servidores.find((x) => x.id === a.servidor);
          if (!s || typeof a.ferramenta !== "string") throw new Error("Servidor ou ferramenta não informados.");
          const r = await chamarFerramenta(s, a.ferramenta, a.args && typeof a.args === "object" && !Array.isArray(a.args) ? (a.args as Record<string, unknown>) : {}, (url, corpo) => postarJson(url, corpo), async () => false);
          if (r.recusada) throw new Error(`Recusada: ${r.recusada}.`);
          return r.texto;
        },
      }]
    : [];
  if (arquivos.reduce((n, a) => n + a.fonte.length, 0) > 240_000) return falha(413, "Arquivos grandes demais (máximo 240 mil caracteres no total).");
  if (arquivos.some((a) => /(^|\/)\.\.(\/|$)/.test(a.caminho))) return falha(400, "Caminho de arquivo inválido.");

  const perfil = perfilDe(agente);
  const skill = skillManual ?? perfil.skill;
  const un = cerebroUnico(req.headers);
  if (un === "invalido") return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");
  if (!un) return falha(503, "O agente precisa de uma IA ligada. Cole uma chave grátis em Conexões → Conselho de IAs (ou configure a chave do servidor).");

  const enc = new TextEncoder();
  const ctrl = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      ctrl.abort();
    },
    async start(ctl) {
      const emit = (ev: Evento | { t: "erro"; erro: string }) => {
        try {
          ctl.enqueue(enc.encode(JSON.stringify(ev) + "\n"));
        } catch {
          /* conexão fechada */
        }
      };
      const timer = setTimeout(() => ctrl.abort(), 110_000);
      try {
        await executarAgente({
          pedido,
          historico,
          skills: [...escolherSkills(pedido, skill), ...skillsExtras.filter((x) => !avaliarRisco(x.instrucoes).bloqueios.length).map((x) => ({ id: x.id, nome: x.nome, gatilho: /$^/, instrucoes: x.instrucoes }))].slice(0, 4),
          quem: identidade(agente),
          permitidas: extras.length ? [...perfil.ferramentas, "mcp_chamar"] : perfil.ferramentas,
          ganchos,
          extras,
          contexto: [projeto && projeto.notas.length ? blocoDoProjeto(projeto) : "", blocoDeMemoria(memoria)].filter(Boolean).join("\n\n") || undefined,
          signal: ctrl.signal,
          emit,
          ctx: { arquivos, web: process.env.MAXIMUS_WEB !== "0" },
          llm: (m) => conversarUmaVez(un.key, m, ctrl.signal, un.proprio ? 3000 : 1200, 8000, un.cfg),
        });
      } catch (err) {
        emit({ t: "erro", erro: ctrl.signal.aborted ? "O pedido demorou demais ou foi cancelado." : avisoDoErro(err) });
      } finally {
        clearTimeout(timer);
        try {
          ctl.close();
        } catch {
          /* já fechado */
        }
      }
    },
  });
  return new Response(stream, { headers: { ...SEM_CACHE, "Content-Type": "application/x-ndjson; charset=utf-8" } });
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
