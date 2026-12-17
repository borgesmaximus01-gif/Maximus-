import { argon2id } from "hash-wasm";
import { ARGON, chavesIndice, cifrar, decifrar, senhaFraca } from "./cofre";
import type { Doc } from "./docs";

/**
 * Backup cifrado LOCAL: um arquivo que você guarda onde quiser. Cifra em duas camadas (XChaCha20-Poly1305 + AES-256-GCM), chave
 * derivada da senha com Argon2id e sal aleatório. Nada sai do aparelho. Segredos (chaves de IA, tokens de Spotify/Google, token do
 * motor) NUNCA entram no arquivo: depois de restaurar, entre com as chaves de novo.
 * Não é o Cofre de sincronização (que fica no servidor, já cifrado): é uma cópia de segurança em arquivo.
 */
export type Armazem = { length: number; key(i: number): string | null; getItem(k: string): string | null; setItem(k: string, v: string): void };
const PREFIXO = /^maximus\./;
const SEGREDO = /^maximus\.(conselho|conexoes|fabrica|motor\.v1|oauth|spotify)/;
export const LIMITE_BYTES = 20 * 1024 * 1024;
const enc = new TextEncoder();
const b64 = (u: Uint8Array) => btoa(String.fromCharCode(...u));
const deb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export type Conteudo = { v: 1; criado: number; chaves: Record<string, string>; docs: Doc[] };
export type Arquivo = { maximus: "backup"; v: 1; sal: string; iv: string; carga: string };

export const ehSegredo = (k: string) => SEGREDO.test(k);

export function coletar(a: Armazem, docs: Doc[], agora = Date.now()): { c: Conteudo; excluidas: string[] } {
  const chaves: Record<string, string> = {};
  const excluidas: string[] = [];
  for (let i = 0; i < a.length; i++) {
    const k = a.key(i);
    if (!k || !PREFIXO.test(k)) continue;
    if (ehSegredo(k)) { excluidas.push(k); continue; }
    const v = a.getItem(k);
    if (v !== null) chaves[k] = v;
  }
  return { c: { v: 1, criado: agora, chaves, docs }, excluidas };
}

async function chaveDaSenha(senha: string, sal: Uint8Array) {
  const mestre = (await argon2id({ password: enc.encode(senha), salt: sal, iterations: ARGON.iterations, parallelism: ARGON.parallelism, memorySize: ARGON.memoryMiB * 1024, hashLength: 32, outputType: "binary" })) as Uint8Array;
  return (await chavesIndice(mestre)).wrap;
}

export async function criarBackup(c: Conteudo, senha: string): Promise<Arquivo> {
  const fraca = senhaFraca(senha);
  if (fraca) throw new Error(fraca);
  const texto = JSON.stringify(c);
  if (enc.encode(texto).length > LIMITE_BYTES) throw new Error("Backup grande demais (máximo 20 MB).");
  const sal = crypto.getRandomValues(new Uint8Array(16));
  const { iv, carga } = await cifrar(await chaveDaSenha(senha, sal), texto);
  return { maximus: "backup", v: 1, sal: b64(sal), iv, carga };
}

/** Abre e valida. Senha errada ou arquivo adulterado → erro único (a cifra autenticada não distingue). */
export async function abrirBackup(arq: unknown, senha: string): Promise<Conteudo> {
  const a = arq as Partial<Arquivo> | null;
  if (!a || a.maximus !== "backup" || a.v !== 1 || typeof a.sal !== "string" || typeof a.iv !== "string" || typeof a.carga !== "string" || a.carga.length > 40_000_000) throw new Error("Arquivo de backup inválido.");
  let texto: string;
  try {
    texto = await decifrar(await chaveDaSenha(senha, deb64(a.sal)), a.iv, a.carga);
  } catch {
    throw new Error("Senha errada ou arquivo alterado.");
  }
  const c = JSON.parse(texto) as Conteudo;
  if (c?.v !== 1 || typeof c.chaves !== "object" || c.chaves === null || !Array.isArray(c.docs)) throw new Error("Conteúdo do backup inválido.");
  return c;
}

/** Restaura só chaves "maximus.*" que não sejam segredo (mesmo que o arquivo traga outras). Devolve quantas gravou. */
export function restaurarChaves(a: Pick<Armazem, "setItem">, c: Conteudo): number {
  let n = 0;
  for (const [k, v] of Object.entries(c.chaves)) {
    if (!PREFIXO.test(k) || ehSegredo(k) || typeof v !== "string" || v.length > 5_000_000) continue;
    a.setItem(k, v);
    n++;
  }
  return n;
}
