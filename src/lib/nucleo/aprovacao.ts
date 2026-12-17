import { ACOES, decidirAcao, type Acao } from "./agentes";

/**
 * Modelo de aprovação (um único dono). O cliente NÃO é confiável: quem decide é o servidor.
 *  - Ação "livre" na ficha do agente: permitida.   - "negado": nunca.
 *  - "aprovacao": só com um bilhete assinado (HMAC-SHA256) pelo servidor, amarrado ao agente, à ação e ao conteúdo
 *    exato (hash dos parâmetros), com validade curta e uso único. Mudou um byte dos parâmetros, o bilhete não vale.
 *  - Quem emite o bilhete precisa provar que é o dono: cabeçalho `x-maximus-dono` igual a MAXIMUS_DONO_TOKEN.
 *    Sem MAXIMUS_DONO_TOKEN e MAXIMUS_APROVACAO_SEGREDO configurados no servidor, nenhuma ação sob aprovação passa
 *    (falha fechada). O uso único vale por instância do servidor (memória); em serverless com várias instâncias o
 *    teto real é a validade de 5 minutos.
 */
export const H_DONO = "x-maximus-dono";
const VALIDADE_MS = 5 * 60_000;
const usados = new Map<string, number>();

const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => Buffer.from(b instanceof Uint8Array ? b : new Uint8Array(b)).toString("base64url");

async function sha256(s: string) {
  return b64(await crypto.subtle.digest("SHA-256", enc.encode(s)));
}
async function hmac(segredo: string, dado: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", k, enc.encode(dado)));
}
/** JSON com chaves em ordem, para o hash não depender da ordem em que o cliente as escreveu. */
export function canonico(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canonico((v as Record<string, unknown>)[k])}`).join(",")}}`;
  return JSON.stringify(v) ?? "null";
}
function iguais(a: string, b: string) {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

export function donoAutorizado(h: Headers, env: Record<string, string | undefined> = process.env): boolean {
  const esperado = env.MAXIMUS_DONO_TOKEN;
  const dado = h.get(H_DONO);
  if (!esperado || esperado.length < 16 || !dado) return false;
  return iguais(dado, esperado);
}

export type Pedido = { agente: string; acao: Acao; params: unknown };
export async function emitirBilhete(p: Pedido, env: Record<string, string | undefined> = process.env, agora = Date.now()): Promise<string | null> {
  const segredo = env.MAXIMUS_APROVACAO_SEGREDO;
  if (!segredo || segredo.length < 16 || !ACOES.includes(p.acao) || decidirAcao(p.agente, p.acao) !== "aprovacao") return null;
  const corpo = b64(enc.encode(JSON.stringify({ a: p.agente, x: p.acao, h: await sha256(canonico(p.params)), e: agora + VALIDADE_MS, n: crypto.randomUUID() })));
  return `v1.${corpo}.${await hmac(segredo, `v1.${corpo}`)}`;
}

export type Decisao = { ok: true } | { ok: false; motivo: string };
/** A única porta para executar algo com efeito: confere a ficha do agente e, se preciso, o bilhete. */
export async function autorizar(p: Pedido, bilhete: string | null | undefined, env: Record<string, string | undefined> = process.env, agora = Date.now()): Promise<Decisao> {
  const regra = decidirAcao(p.agente, p.acao);
  if (regra === "negado") return { ok: false, motivo: "este agente não tem essa permissão" };
  if (regra === "livre") return { ok: true };
  const segredo = env.MAXIMUS_APROVACAO_SEGREDO;
  if (!segredo || segredo.length < 16) return { ok: false, motivo: "aprovação não configurada no servidor" };
  if (!bilhete) return { ok: false, motivo: "falta a aprovação do dono" };
  const partes = bilhete.split(".");
  if (partes.length !== 3 || partes[0] !== "v1") return { ok: false, motivo: "bilhete inválido" };
  if (!iguais(partes[2], await hmac(segredo, `v1.${partes[1]}`))) return { ok: false, motivo: "bilhete inválido" };
  let c: { a?: unknown; x?: unknown; h?: unknown; e?: unknown; n?: unknown };
  try {
    c = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
  } catch {
    return { ok: false, motivo: "bilhete inválido" };
  }
  if (typeof c.e !== "number" || c.e < agora) return { ok: false, motivo: "bilhete expirado" };
  if (c.a !== p.agente || c.x !== p.acao) return { ok: false, motivo: "bilhete de outra ação" };
  if (typeof c.h !== "string" || !iguais(c.h, await sha256(canonico(p.params)))) return { ok: false, motivo: "os parâmetros mudaram depois da aprovação" };
  const id = String(c.n);
  for (const [k, e] of usados) if (e < agora) usados.delete(k);
  if (usados.has(id)) return { ok: false, motivo: "bilhete já usado" };
  usados.set(id, c.e as number);
  return { ok: true };
}
