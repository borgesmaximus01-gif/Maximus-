import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { AGENTS } from "@/lib/agents";
import { SEM_CACHE, criarPorteiro, criarPorteiroGet, falha } from "@/lib/apiguard";
import { think } from "@/lib/brain";
import { criarRegistro, type Ferramenta } from "@/lib/nucleo/ferramentas";
import { LlmRoteado, SEM_LLM, chavesDoPedido, type Llm } from "@/lib/nucleo/llm";
import { ClienteMcp, ferramentasDoMcp, lerServidoresDoAmbiente } from "@/lib/nucleo/mcp";
import { Memoria } from "@/lib/nucleo/memoria";
import { provedoresDisponiveis } from "@/lib/nucleo/modelos";
import { trabalhar } from "@/lib/nucleo/motor";
import { estrategia, Traces } from "@/lib/nucleo/traces";
import { RunSchema } from "@/lib/nucleo/tipos";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/*
 * Núcleo agentic (NDJSON, uma linha JSON por evento):
 *   {"t":"ev","tipo","texto","tarefa"?}   o que o agente está fazendo (plano, tarefa, retentativa, aprovação, conferência)
 *   {"t":"run","run":{…}}                 checkpoint do trabalho (o cliente guarda; serve para retomar)
 *   {"t":"fim", texto, estado, run, pendencias, notas, fontes, memoria:{itens,removidos}, aprendido, traces}   sempre o último
 * O servidor NÃO guarda nada: memória, traces e o trabalho em andamento vêm no pedido e voltam no "fim".
 * Aprovação: o que é arriscado volta em "pendencias"; o cliente reenvia { run, aprovar:[ids] } depois que o usuário confirmar.
 * Mesma porta de entrada das outras rotas (origem, tipo, taxa, tamanho), mais o filtro local de crise e injeção.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_AGENTE) || 4, 30, 600_000);
const entradaGet = criarPorteiroGet(30, 120);

const Corpo = z
  .object({
    pedido: z.string().trim().min(2).max(2000),
    memoria: z.unknown().optional(),
    traces: z.array(z.unknown()).max(500).optional(),
    run: z.unknown().optional(),
    aprovar: z.array(z.string().max(24)).max(20).optional(),
    retentarFalhas: z.boolean().optional(),
    autonomia: z.enum(["sugerir", "agir"]).optional(),
    orcamento: z.enum(["gratis", "equilibrado", "qualidade"]).optional(),
    permitirPago: z.boolean().optional(),
  })
  .strict();

/** Ferramentas MCP das pastas e servidores configurados pelo DONO do servidor (nunca pelo cliente). */
async function ferramentasExternas(signal: AbortSignal): Promise<{ ferramentas: Ferramenta[]; avisos: string[] }> {
  const { servidores, erros } = lerServidoresDoAmbiente(process.env.MAXIMUS_MCP_SERVERS, process.env.MAXIMUS_MCP_LOCAL === "1");
  const avisos = [...erros];
  const ferramentas: Ferramenta[] = [];
  await Promise.all(
    servidores.map(async (s) => {
      try {
        ferramentas.push(...(await ferramentasDoMcp(new ClienteMcp(s), signal)));
      } catch {
        avisos.push(`O servidor MCP "${s.nome}" não respondeu.`);
      }
    }),
  );
  return { ferramentas, avisos };
}

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Pedido fora do formato.");
  const c = p.data;

  let retomarDe: z.infer<typeof RunSchema> | undefined;
  if (c.run !== undefined) {
    const r = RunSchema.safeParse(c.run);
    if (!r.success) return falha(400, "O trabalho a retomar está fora do formato.");
    retomarDe = r.data;
  }
  const { chaves, invalido } = chavesDoPedido(req.headers);
  if (invalido) return falha(400, "A configuração da IA está fora do formato. Salve de novo em Conexões → Conselho de IAs.");

  // Crise e injeção continuam sendo tratadas pelo cérebro local, sem acionar agentes nem ferramentas.
  const local = think({ mode: "jarvis", messages: [{ role: "user", content: c.pedido }] });
  const enc = new TextEncoder();
  const ctrl = new AbortController();
  const stream = new ReadableStream<Uint8Array>({
    cancel() {
      ctrl.abort();
    },
    async start(ctl) {
      const emit = (o: Record<string, unknown>) => {
        try {
          ctl.enqueue(enc.encode(JSON.stringify(o) + "\n"));
        } catch {
          /* conexão fechada */
        }
      };
      try {
        if (local.flag && !retomarDe) {
          emit({ t: "fim", texto: local.text, estado: "concluido", flag: local.flag, pendencias: [], notas: [], fontes: [], memoria: { itens: [], removidos: [] }, aprendido: [], traces: [] });
          return;
        }
        const timer = setTimeout(() => ctrl.abort(), 280_000);
        try {
          const memoria = new Memoria(c.memoria);
          const traces = new Traces(c.traces);
          const antes = Date.now();
          const est = estrategia(traces.itens);
          const llm: Llm = Object.keys(chaves).length ? new LlmRoteado({ chaves, ajustes: est.ajustesModelo, orcamento: c.orcamento, permitirPago: c.permitirPago === true, traces, limiteChamadas: 24 }) : SEM_LLM;
          const ext = await ferramentasExternas(ctrl.signal);
          const registro = criarRegistro(ext.ferramentas);
          const r = await trabalhar(c.pedido, {
            llm,
            memoria,
            traces,
            registro,
            autonomia: c.autonomia ?? "sugerir",
            retomarDe,
            aprovar: c.aprovar,
            retentarFalhas: c.retentarFalhas,
            ferr: { arquivosRaiz: process.env.MAXIMUS_ARQUIVOS_DIR || undefined },
            aoEvento: (ev) => emit({ t: "ev", tipo: ev.tipo, texto: ev.texto, tarefa: ev.tarefa }),
            aoCheckpoint: (run) => emit({ t: "run", run }),
            signal: ctrl.signal,
          });
          emit({
            t: "fim",
            texto: r.texto,
            estado: r.estado,
            run: r.run,
            pendencias: r.pendencias,
            notas: [...ext.avisos, ...r.notas],
            fontes: r.run.fontes,
            memoria: memoria.mudancasDesde(antes),
            aprendido: r.aprendido.map((a) => ({ acao: a.acao, tipo: a.item.tipo, texto: a.item.texto })),
            traces: r.tracesNovos,
            modelos: provedoresDisponiveis(chaves),
          });
        } finally {
          clearTimeout(timer);
        }
      } catch {
        emit({ t: "fim", texto: "Não consegui concluir este trabalho agora. Tente de novo em instantes.", estado: "falhou", pendencias: [], notas: [], fontes: [], memoria: { itens: [], removidos: [] }, aprendido: [], traces: [] });
      } finally {
        try {
          ctl.close();
        } catch {
          /* já fechado */
        }
      }
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", ...SEM_CACHE } });
}

/** Capacidades: o que o núcleo tem neste servidor (sem segredos). */
export async function GET(req: Request) {
  const bloqueio = entradaGet(req);
  if (bloqueio) return bloqueio;
  const { chaves } = chavesDoPedido(req.headers);
  const { servidores, erros } = lerServidoresDoAmbiente(process.env.MAXIMUS_MCP_SERVERS, process.env.MAXIMUS_MCP_LOCAL === "1");
  const registro = criarRegistro();
  return NextResponse.json(
    {
      agentes: Object.keys(AGENTS).length,
      provedores: provedoresDisponiveis(chaves),
      ferramentas: registro.listar().map((f) => ({ nome: f.nome, risco: f.risco })),
      arquivos: Boolean(process.env.MAXIMUS_ARQUIVOS_DIR),
      mcp: { servidores: servidores.map((s) => s.nome), erros },
    },
    { headers: SEM_CACHE },
  );
}
