import { z } from "zod";

/**
 * Protocolo de Continuidade: backup e restauração do que o Max guarda NESTE aparelho, e um ponto de retomada.
 * Segredos (chaves de IA, conexões, tokens) ficam de fora de propósito: nunca entram num arquivo de backup.
 * O arquivo leva um SHA-256 do conteúdo para detectar corrupção (não é assinatura: quem edita o arquivo recalcula o hash).
 */
export const INCLUIDAS = ["maximus.v1", "maximus.memoria.v1", "maximus.decisoes.v1", "maximus.reflexoes.v1", "maximus.chats.v1", "maximus.painel.v1", "maximus.pratica.v1", "maximus.projetos.v1", "maximus.fabrica.v1", "maximus.regime.v1", "maximus.agente.diario.v1", "maximus.ligacoes.v1", "maximus.nav.v1"] as const;
export const SEGREDOS = ["maximus.conexoes.v1", "maximus.conselho.v1", "maximus.cerebro.v1", "maximus.mcp.v1", "maximus.oauth.estado", "maximus.spotify.verificador", "maximus.plugins.v1", "maximus.ganchos.v1"] as const;
export const CHAVE_RETOMADA = "maximus.retomada.v1";
export const LIMITE_BACKUP = 4_000_000;

export type Armazem = Pick<Storage, "getItem" | "setItem">;
const Arquivo = z.object({ v: z.literal(1), criado: z.string().max(40), itens: z.record(z.string(), z.string().max(LIMITE_BACKUP)), sha256: z.string().length(64) }).strict();
export type Arquivo = z.infer<typeof Arquivo>;

async function sha256(texto: string): Promise<string> {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}
const canonico = (itens: Record<string, string>) => JSON.stringify(Object.keys(itens).sort().map((k) => [k, itens[k]]));

export async function exportar(a: Armazem, agora = new Date()): Promise<{ arquivo: Arquivo; chaves: string[] }> {
  const itens: Record<string, string> = {};
  for (const k of INCLUIDAS) { const v = a.getItem(k); if (v !== null) itens[k] = v; }
  return { arquivo: { v: 1, criado: agora.toISOString(), itens, sha256: await sha256(canonico(itens)) }, chaves: Object.keys(itens) };
}

export type ResultadoImportacao = { ok: true; restauradas: string[]; ignoradas: string[] } | { ok: false; motivo: string };
/** Restaura só chaves da lista permitida; recusa arquivo corrompido, grande demais ou com hash que não confere. */
export async function importar(bruto: string, a: Armazem): Promise<ResultadoImportacao> {
  if (bruto.length > LIMITE_BACKUP * 2) return { ok: false, motivo: "Arquivo grande demais." };
  let obj: unknown;
  try { obj = JSON.parse(bruto); } catch { return { ok: false, motivo: "O arquivo não é um backup do Max (JSON inválido)." }; }
  const p = Arquivo.safeParse(obj);
  if (!p.success) return { ok: false, motivo: "O arquivo não tem o formato de backup do Max." };
  if ((await sha256(canonico(p.data.itens))) !== p.data.sha256) return { ok: false, motivo: "O arquivo foi alterado ou está corrompido (o hash não confere)." };
  const permitidas = new Set<string>(INCLUIDAS);
  const restauradas: string[] = [], ignoradas: string[] = [];
  for (const [k, v] of Object.entries(p.data.itens)) {
    if (!permitidas.has(k)) { ignoradas.push(k); continue; }
    try { JSON.parse(v); } catch { ignoradas.push(k); continue; }
    a.setItem(k, v);
    restauradas.push(k);
  }
  return { ok: true, restauradas, ignoradas };
}

export const Retomada = z.object({ aba: z.string().max(30), quando: z.number().int().min(0), nota: z.string().max(300).optional() }).strict();
export type Retomada = z.infer<typeof Retomada>;
export function guardarRetomada(a: Armazem, r: Retomada) { try { a.setItem(CHAVE_RETOMADA, JSON.stringify(Retomada.parse(r))); return true; } catch { return false; } }
export function lerRetomada(a: Pick<Storage, "getItem">): Retomada | null {
  try { const p = Retomada.safeParse(JSON.parse(a.getItem(CHAVE_RETOMADA) ?? "null")); return p.success ? p.data : null; } catch { return null; }
}
