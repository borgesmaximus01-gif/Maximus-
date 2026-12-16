import http from "node:http";
import type { AddressInfo } from "node:net";

/** Servidores HTTP de verdade em 127.0.0.1 (porta livre) para exercitar o código por rede real, não por substituição de fetch. */
export type Req = { method: string; url: string; headers: http.IncomingHttpHeaders; json: unknown; texto: string };
export type Res = { status?: number; headers?: Record<string, string>; corpo?: string; json?: unknown; atrasoMs?: number };
export type Servidor = { url: string; porta: number; reqs: Req[]; fechar: () => Promise<void> };

export async function subir(handler: (r: Req) => Res | Promise<Res>): Promise<Servidor> {
  const reqs: Req[] = [];
  const srv = http.createServer(async (rq, rs) => {
    const partes: Buffer[] = [];
    for await (const p of rq) partes.push(p as Buffer);
    const texto = Buffer.concat(partes).toString("utf8");
    let json: unknown;
    try {
      json = texto ? JSON.parse(texto) : undefined;
    } catch {
      json = undefined;
    }
    const r: Req = { method: rq.method ?? "GET", url: rq.url ?? "/", headers: rq.headers, json, texto };
    reqs.push(r);
    const out = await handler(r);
    if (out.atrasoMs) await new Promise((ok) => setTimeout(ok, out.atrasoMs));
    rs.writeHead(out.status ?? 200, { "Content-Type": out.json !== undefined ? "application/json" : "text/plain; charset=utf-8", ...(out.headers ?? {}) });
    rs.end(out.json !== undefined ? JSON.stringify(out.json) : (out.corpo ?? ""));
  });
  await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
  const porta = (srv.address() as AddressInfo).port;
  return { url: `http://127.0.0.1:${porta}`, porta, reqs, fechar: () => new Promise((ok) => { srv.closeAllConnections?.(); srv.close(() => ok()); }) };
}

/** Provedor compatível com a API de chat da OpenAI. `responder` decide o conteúdo (ou o erro) por chamada. */
export type Chamada = { modelo: string; mensagens: { role: string; content: string }[]; chave: string; extra: Record<string, unknown> };
export function provedorFalso(responder: (c: Chamada, n: number) => { texto?: string; status?: number; atrasoMs?: number } | Promise<{ texto?: string; status?: number; atrasoMs?: number }>) {
  let n = 0;
  const chamadas: Chamada[] = [];
  const srv = subir(async (r) => {
    const b = r.json as { model: string; messages: Chamada["mensagens"] } & Record<string, unknown>;
    const { model, messages, ...extra } = b;
    const c: Chamada = { modelo: model, mensagens: messages, chave: String(r.headers.authorization ?? "").replace(/^Bearer /, ""), extra };
    chamadas.push(c);
    const o = await responder(c, ++n);
    if (o.status && o.status >= 400) return { status: o.status, json: { error: { message: "falha simulada" } }, atrasoMs: o.atrasoMs };
    return { json: { choices: [{ message: { content: o.texto ?? "" } }] }, atrasoMs: o.atrasoMs };
  });
  return { srv, chamadas };
}
