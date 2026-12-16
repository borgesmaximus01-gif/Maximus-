import { z } from "../zod";
import { ErroFerramenta, type Ferramenta } from "./ferramentas";

/**
 * Cliente MCP (Model Context Protocol) pelo transporte "Streamable HTTP": JSON-RPC 2.0 por POST, resposta em JSON ou em SSE.
 * É o mínimo para uso real: initialize → notifications/initialized → tools/list → tools/call.
 *
 * Quem decide quais servidores existem é o DONO do servidor (variável MAXIMUS_MCP_SERVERS); o navegador nunca envia um endereço,
 * então não há SSRF por aqui. Cada ferramenta MCP vira uma ferramenta do agente com risco "externa" (sempre pede aprovação),
 * salvo as que o servidor marca como somente leitura (readOnlyHint) E que o dono declarou `confiavel: true`.
 * O que o servidor devolve é DADO NÃO CONFIÁVEL: entra nos prompts delimitado, nunca como instrução.
 */
export const ServidorMcpSchema = z
  .object({
    nome: z.string().regex(/^[a-z][a-z0-9-]{1,23}$/),
    url: z.string().url().max(500),
    token: z.string().min(8).max(400).optional(),
    confiavel: z.boolean().optional(),
  })
  .strict();
export type ServidorMcp = z.infer<typeof ServidorMcpSchema>;

const VERSAO_PROTOCOLO = "2025-06-18";
const MAX_RESPOSTA = 1_000_000;

export function lerServidoresDoAmbiente(bruto: string | undefined, permitirLocal = false): { servidores: ServidorMcp[]; erros: string[] } {
  if (!bruto) return { servidores: [], erros: [] };
  let j: unknown;
  try {
    j = JSON.parse(bruto);
  } catch {
    return { servidores: [], erros: ["MAXIMUS_MCP_SERVERS não é um JSON válido."] };
  }
  const lista = Array.isArray(j) ? j.slice(0, 8) : [];
  const servidores: ServidorMcp[] = [];
  const erros: string[] = [];
  for (const [i, x] of lista.entries()) {
    const p = ServidorMcpSchema.safeParse(x);
    if (!p.success) {
      erros.push(`Servidor MCP #${i + 1} fora do formato.`);
      continue;
    }
    const u = new URL(p.data.url);
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(u.hostname);
    if (u.protocol !== "https:" && !(permitirLocal && local && u.protocol === "http:")) {
      erros.push(`Servidor MCP "${p.data.nome}": só https (http apenas em localhost com MAXIMUS_MCP_LOCAL=1).`);
      continue;
    }
    if (servidores.some((s) => s.nome === p.data.nome)) {
      erros.push(`Servidor MCP "${p.data.nome}" repetido.`);
      continue;
    }
    servidores.push(p.data);
  }
  return { servidores, erros };
}

type Rpc = { jsonrpc: "2.0"; id?: number; result?: unknown; error?: { code: number; message: string } };
export type ToolMcp = { name: string; description?: string; inputSchema?: { required?: string[]; properties?: Record<string, unknown> }; annotations?: { readOnlyHint?: boolean } };

export class ClienteMcp {
  private id = 0;
  private sessao?: string;
  private pronto = false;
  constructor(
    readonly cfg: ServidorMcp,
    private fetchImpl: typeof fetch = fetch,
  ) {}

  private cabecalhos(): Record<string, string> {
    return {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
      ...(this.pronto ? { "MCP-Protocol-Version": VERSAO_PROTOCOLO } : {}),
      ...(this.sessao ? { "Mcp-Session-Id": this.sessao } : {}),
      ...(this.cfg.token ? { Authorization: `Bearer ${this.cfg.token}` } : {}),
    };
  }

  private async enviar(corpo: Record<string, unknown>, esperaResposta: boolean, signal?: AbortSignal): Promise<unknown> {
    const res = await this.fetchImpl(this.cfg.url, { method: "POST", headers: this.cabecalhos(), body: JSON.stringify(corpo), signal, redirect: "error" });
    const sid = res.headers.get("mcp-session-id");
    if (sid && /^[\x21-\x7e]{1,128}$/.test(sid)) this.sessao = sid;
    if (!res.ok) {
      await res.body?.cancel().catch(() => {});
      throw new ErroFerramenta(`O servidor MCP "${this.cfg.nome}" respondeu ${res.status}.`, res.status >= 500 || res.status === 429);
    }
    if (!esperaResposta) {
      await res.body?.cancel().catch(() => {});
      return undefined;
    }
    const texto = await res.text();
    if (texto.length > MAX_RESPOSTA) throw new ErroFerramenta("Resposta MCP grande demais.");
    const tipo = res.headers.get("content-type") ?? "";
    const mensagens: Rpc[] = [];
    if (tipo.includes("text/event-stream")) {
      for (const bloco of texto.split(/\n\n+/)) {
        const dado = bloco
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trim())
          .join("\n");
        if (dado) {
          try {
            mensagens.push(JSON.parse(dado) as Rpc);
          } catch {
            /* evento que não é JSON: ignora */
          }
        }
      }
    } else {
      try {
        const j = JSON.parse(texto) as Rpc | Rpc[];
        mensagens.push(...(Array.isArray(j) ? j : [j]));
      } catch {
        throw new ErroFerramenta("O servidor MCP devolveu algo que não é JSON.");
      }
    }
    const r = mensagens.find((m) => m.id === corpo.id);
    if (!r) throw new ErroFerramenta("O servidor MCP não respondeu a esse pedido.", true);
    if (r.error) throw new ErroFerramenta(`MCP "${this.cfg.nome}": ${String(r.error.message).slice(0, 160)}`);
    return r.result;
  }

  async iniciar(signal?: AbortSignal): Promise<void> {
    if (this.pronto) return;
    await this.enviar({ jsonrpc: "2.0", id: ++this.id, method: "initialize", params: { protocolVersion: VERSAO_PROTOCOLO, capabilities: {}, clientInfo: { name: "maximus", version: "1.0" } } }, true, signal);
    await this.enviar({ jsonrpc: "2.0", method: "notifications/initialized" }, false, signal);
    this.pronto = true;
  }

  async listar(signal?: AbortSignal): Promise<ToolMcp[]> {
    await this.iniciar(signal);
    const r = (await this.enviar({ jsonrpc: "2.0", id: ++this.id, method: "tools/list", params: {} }, true, signal)) as { tools?: ToolMcp[] } | undefined;
    return (r?.tools ?? []).filter((t) => typeof t?.name === "string" && /^[A-Za-z0-9_.-]{1,48}$/.test(t.name)).slice(0, 40);
  }

  async chamar(nome: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<string> {
    await this.iniciar(signal);
    const r = (await this.enviar({ jsonrpc: "2.0", id: ++this.id, method: "tools/call", params: { name: nome, arguments: args } }, true, signal)) as { content?: { type?: string; text?: string }[]; isError?: boolean } | undefined;
    const texto = (r?.content ?? [])
      .filter((c) => c?.type === "text" && typeof c.text === "string")
      .map((c) => c.text as string)
      .join("\n")
      .slice(0, 8000);
    if (r?.isError) throw new ErroFerramenta(`A ferramenta MCP "${nome}" informou erro: ${texto.slice(0, 160)}`);
    return texto || "(sem texto na resposta)";
  }
}

/** Descobre as ferramentas de um servidor e as expõe ao agente como `mcp.<servidor>.<ferramenta>`. */
export async function ferramentasDoMcp(cliente: ClienteMcp, signal?: AbortSignal): Promise<Ferramenta[]> {
  const tools = await cliente.listar(signal);
  return tools.map((t) => {
    const somenteLeitura = t.annotations?.readOnlyHint === true && cliente.cfg.confiavel === true;
    const obrigatorios = t.inputSchema?.required ?? [];
    const args = z.record(z.string().max(60), z.unknown()).refine((a) => JSON.stringify(a).length <= 4000, "argumentos grandes demais").refine((a) => obrigatorios.every((k) => k in a), `faltam argumentos obrigatórios: ${obrigatorios.join(", ")}`);
    return {
      nome: `mcp.${cliente.cfg.nome}.${t.name}`.slice(0, 60).toLowerCase(),
      descricao: `[MCP ${cliente.cfg.nome}] ${(t.description ?? t.name).slice(0, 200)}`,
      risco: somenteLeitura ? "leitura" : "externa",
      args: args as z.ZodType<Record<string, unknown>>,
      timeoutMs: 25_000,
      executar: async (a: Record<string, unknown>, c: { signal?: AbortSignal }) => ({ texto: await cliente.chamar(t.name, a, c.signal) }),
    } satisfies Ferramenta<Record<string, unknown>> as unknown as Ferramenta;
  });
}
