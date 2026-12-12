import { sha256 } from "@noble/hashes/sha2.js";
import { hmac } from "@noble/hashes/hmac.js";
import { bytesToHex, hexToBytes, utf8ToBytes, randomBytes } from "@noble/hashes/utils.js";
import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";

/**
 * Log auditável: cada entrada guarda quem decidiu, por quê, o modelo REAL usado e o hash das entradas e saídas.
 * As entradas formam uma corrente (cada uma inclui o hash da anterior): apagar ou editar qualquer uma quebra a verificação.
 * O texto integral (corpo) só é gravado SELADO (XChaCha20-Poly1305); sem a chave de selagem ele não é gravado,
 * porque o repositório é público. O envelope (quem, quando, modelo, hashes) é sempre legível e verificável sem a chave.
 */
export type Tipo = "acao" | "revisao" | "delegacao" | "aprendizado" | "bloqueio" | "controle" | "suspensao" | "sistema";
export type Entrada = {
  v: 1;
  seq: number;
  ts: string;
  tick: string;
  tipo: Tipo;
  fase: "trabalho" | "aprendizado";
  agente: string;
  tarefa?: string;
  /** quem tomou a decisão e por quê, nas palavras do agente (ou do orquestrador, quando for regra) */
  decisao: { quem: string; porque: string };
  modelo?: { provedor: string; pedido: string; real: string };
  fallback?: { de: string; para: string; motivo: string }[];
  entrada?: { hash: string };
  saida?: { hash: string };
  tokens?: { entrada?: number; saida?: number };
  ms?: number;
  resultado: "ok" | "erro" | "bloqueado" | "rejeitado" | "recusado";
  detalhe?: string;
  /** texto integral, em um de dois formatos: selado (base64: nonce + cifra) ou aberto (só se o dono liberar) */
  selado?: string;
  corpo?: Corpo;
  prev: string;
  hash: string;
};
export type Corpo = { entrada?: string; saida?: string; justificativa?: string };
export type Rascunho = Omit<Entrada, "v" | "seq" | "ts" | "prev" | "hash" | "selado" | "corpo">;
export const GENESIS = "0".repeat(64);

/** JSON com chaves em ordem fixa, para o mesmo conteúdo dar sempre o mesmo hash. */
export function canonico(x: unknown): string {
  if (x === null || typeof x !== "object") return JSON.stringify(x) ?? "null";
  if (Array.isArray(x)) return `[${x.map(canonico).join(",")}]`;
  const o = x as Record<string, unknown>;
  return `{${Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => `${JSON.stringify(k)}:${canonico(o[k])}`).join(",")}}`;
}

export const hashTexto = (t: string, chave?: Uint8Array) => bytesToHex(chave ? hmac(sha256, chave, utf8ToBytes(t)) : sha256(utf8ToBytes(t)));
export const chaveDe = (hex: string | undefined): Uint8Array | undefined => (hex && /^[0-9a-f]{64}$/i.test(hex) ? hexToBytes(hex) : undefined);

export function hashEntrada(e: Omit<Entrada, "hash">): string {
  return bytesToHex(sha256(utf8ToBytes(canonico(e))));
}

export function selar(corpo: unknown, chave: Uint8Array): string {
  const n = randomBytes(24);
  const c = xchacha20poly1305(chave, n).encrypt(utf8ToBytes(canonico(corpo)));
  const out = new Uint8Array(n.length + c.length);
  out.set(n);
  out.set(c, n.length);
  return Buffer.from(out).toString("base64");
}
export function abrir(selado: string, chave: Uint8Array): unknown {
  const b = new Uint8Array(Buffer.from(selado, "base64"));
  return JSON.parse(new TextDecoder().decode(xchacha20poly1305(chave, b.slice(0, 24)).decrypt(b.slice(24))));
}

/** Monta uma entrada completa a partir do rascunho. */
export function encadear(r: Rascunho, ult: { seq: number; hash: string }, ts: string, corpo?: { selado?: string; aberto?: Corpo }): Entrada {
  const base = { v: 1 as const, seq: ult.seq + 1, ts, ...r, ...(corpo?.selado ? { selado: corpo.selado } : {}), ...(corpo?.aberto ? { corpo: corpo.aberto } : {}), prev: ult.hash };
  return { ...base, hash: hashEntrada(base) };
}

/** Confere a corrente. Devolve a primeira entrada quebrada, se houver. */
export function verificar(entradas: Entrada[], inicio: { seq: number; hash: string } = { seq: 0, hash: GENESIS }): { ok: true; n: number } | { ok: false; seq: number; motivo: string } {
  let ant = inicio;
  for (const e of entradas) {
    if (e.seq !== ant.seq + 1) return { ok: false, seq: e.seq, motivo: `sequência esperada ${ant.seq + 1}` };
    if (e.prev !== ant.hash) return { ok: false, seq: e.seq, motivo: "elo com a entrada anterior quebrado" };
    const { hash, ...resto } = e;
    if (hashEntrada(resto) !== hash) return { ok: false, seq: e.seq, motivo: "conteúdo alterado" };
    ant = { seq: e.seq, hash };
  }
  return { ok: true, n: entradas.length };
}
