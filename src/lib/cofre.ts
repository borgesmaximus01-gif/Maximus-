import { z } from "./zod";
import { argon2id } from "hash-wasm";
import { sha256 as sha256Sync } from "@noble/hashes/sha2.js";
import { entropyToMnemonic, mnemonicToEntropy, validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/portuguese.js";

/**
 * Cofre do MAXIMUS v2 — sincroniza os seus dados entre computador e celular sem que o servidor consiga lê-los.
 *
 * Reaproveita três ideias testadas no Bitcoin e vai além de cada uma:
 *
 *  1) Frase de recuperação (como as 24 palavras de uma carteira). Uma semente de 256 bits é a raiz do cofre;
 *     dela saem a chave que cifra os dados (AES-GCM 256) e o endereço do cofre. A semente vira 24 palavras
 *     em português com dígito verificador (padrão BIP39). Com a frase você reabre o cofre mesmo sem a senha.
 *
 *  2) Senha difícil de quebrar em massa. No Bitcoin a frase é protegida por uma derivação leve (PBKDF2, 2048
 *     voltas). Aqui a senha passa por Argon2id com 64 MiB de memória — cada tentativa custa muita RAM, então
 *     chutar senhas em escala fica caríssimo, bem mais do que no padrão do Bitcoin.
 *
 *  3) Prova de trabalho (a mesma da mineração). Toda chamada ao servidor precisa achar um nonce cujo
 *     SHA-256 comece com bits zero. Isso impõe um custo de CPU por requisição e trava robôs que inundam a rota.
 *
 * Envelope (duas peças no servidor, ambas inúteis sem a senha ou a frase):
 *   • índice  @ pid = HKDF(Argon2id(senha, nome), "id-indice")  guarda a semente cifrada com a senha.
 *   • cofre   @ vid = HKDF(semente, "id")                        guarda os dados cifrados com a chave da semente.
 * A senha localiza e abre o índice → semente → cofre. A frase localiza o cofre direto (semente → vid).
 * O servidor vê só id, a prova de posse (guardada como SHA-256) e texto cifrado. Nunca a senha, a frase ou os dados.
 */

export const COFRE_LIMITE = 3_000_000; // bytes de texto cifrado em base64
export const SENHA_MIN = 12;
export const DIFICULDADE_POW = 18; // bits zero à frente do SHA-256 (~260 mil tentativas, fração de segundo)
export const POW_JANELA_MS = 300_000; // o "balde" de tempo da prova de trabalho dura 5 minutos

/* ------------------------------------------------------------- Argon2id (uso intenso de memória) */
export const ARGON = { memoryMiB: 64, iterations: 3, parallelism: 1 } as const;

/* ------------------------------------------------------------- schemas (navegador ↔ servidor) */
const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const b64 = (max: number) => z.string().max(max).regex(/^[A-Za-z0-9+/]+={0,2}$/);
const b64url11 = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
const inteiro = (max: number) => z.number().int().min(0).max(max);

export const Prova = z.object({ p: b64url11, b: inteiro(1e12), n: inteiro(Number.MAX_SAFE_INTEGER) }).strict();
export type Prova = z.infer<typeof Prova>;

export const PedidoCofre = z.discriminatedUnion("op", [
  z.object({ op: z.literal("ler"), id: hex64, auth: hex64, pow: Prova }).strict(),
  z
    .object({
      op: z.literal("gravar"),
      id: hex64,
      auth: hex64,
      iv: b64(24),
      carga: b64(COFRE_LIMITE),
      versaoAnterior: inteiro(1e9),
      pow: Prova,
    })
    .strict(),
  z.object({ op: z.literal("apagar"), id: hex64, auth: hex64, pow: Prova }).strict(),
]);
export type PedidoCofre = z.infer<typeof PedidoCofre>;

const RegistroV2 = z
  .object({ v: z.literal(2), authHash: hex64, iv: b64(24), carga: b64(COFRE_LIMITE), versao: z.number().int().min(1), atualizado: z.number().int() })
  .strict();
// Registros antigos (v1) ainda são lidos para migração automática; nunca mais são gravados.
const RegistroV1 = z
  .object({ v: z.literal(1), authHash: hex64, iv: b64(24), dados: b64(COFRE_LIMITE), versao: z.number().int().min(1), atualizado: z.number().int() })
  .strict();
export const RegistroCofre = z.discriminatedUnion("v", [RegistroV2, RegistroV1]);
export type RegistroCofre = z.infer<typeof RegistroCofre>;

/** Normaliza o registro guardado para a forma que a rota devolve (v1.dados vira carga). */
export function cargaDoRegistro(r: RegistroCofre): { iv: string; carga: string; versao: number; atualizado: number } {
  return { iv: r.iv, carga: r.v === 2 ? r.carga : r.dados, versao: r.versao, atualizado: r.atualizado };
}

/* ------------------------------------------------------------- utilitários de bytes */
const enc = new TextEncoder();
const hex = (b: ArrayBuffer | Uint8Array) => [...(b instanceof Uint8Array ? b : new Uint8Array(b))].map((x) => x.toString(16).padStart(2, "0")).join("");
const paraB64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64urlDe = (u: Uint8Array) => paraB64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/* ------------------------------------------------------------- semente e frase de recuperação */
export type Semente = { bytes: Uint8Array; frase: string };

/** Gera uma semente de 256 bits e a frase de 24 palavras (padrão BIP39, em português, com verificação). */
export function novaSemente(): Semente {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return { bytes, frase: entropyToMnemonic(bytes, wordlist) };
}

export function normalizarFrase(frase: string): string {
  return frase.normalize("NFKD").trim().toLowerCase().replace(/\s+/g, " ");
}

export function fraseValida(frase: string): boolean {
  try {
    return validateMnemonic(normalizarFrase(frase), wordlist);
  } catch {
    return false;
  }
}

/** Recupera a semente de 256 bits a partir da frase; lança erro se o dígito verificador não bater. */
export function sementeDaFrase(frase: string): Uint8Array {
  const f = normalizarFrase(frase);
  if (!validateMnemonic(f, wordlist)) throw new Error("A frase de recuperação não confere. Verifique as 24 palavras e a ordem.");
  return mnemonicToEntropy(f, wordlist);
}

/* ------------------------------------------------------------- derivação de chaves */
async function hkdf(raw: Uint8Array, info: string, bytes = 32): Promise<Uint8Array> {
  const hk = await crypto.subtle.importKey("raw", raw as BufferSource, "HKDF", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(info) }, hk, bytes * 8);
  return new Uint8Array(bits);
}

/** Deriva a chave-mestra da senha com Argon2id (uso intenso de memória). O sal vem do nome do cofre. */
export async function mestreDaSenha(nome: string, senha: string): Promise<Uint8Array> {
  const salDigest = await crypto.subtle.digest("SHA-256", enc.encode(`maximus-cofre-v2:${nome.trim().toLowerCase()}`));
  const out = await argon2id({
    password: enc.encode(senha),
    salt: new Uint8Array(salDigest),
    iterations: ARGON.iterations,
    parallelism: ARGON.parallelism,
    memorySize: ARGON.memoryMiB * 1024,
    hashLength: 32,
    outputType: "binary",
  });
  return out as Uint8Array;
}

export type ChavesIndice = { pid: string; pauth: string; wrap: CryptoKey };
/** Da chave-mestra (senha) saem: endereço do índice, prova de posse do índice e a chave que embrulha a semente. */
export async function chavesIndice(mestre: Uint8Array): Promise<ChavesIndice> {
  const [pid, pauth, wrapRaw] = await Promise.all([hkdf(mestre, "id-indice"), hkdf(mestre, "auth-indice"), hkdf(mestre, "embrulho")]);
  const wrap = await crypto.subtle.importKey("raw", wrapRaw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { pid: hex(pid), pauth: hex(pauth), wrap };
}

export type ChavesCofre = { vid: string; vauth: string; chave: CryptoKey; chaveCrua: string };
/** Da semente saem: endereço do cofre, prova de posse do cofre e a chave AES que cifra os dados. */
export async function chavesCofre(semente: Uint8Array): Promise<ChavesCofre> {
  const [vid, vauth, aes] = await Promise.all([hkdf(semente, "id"), hkdf(semente, "auth"), hkdf(semente, "aes")]);
  const chave = await crypto.subtle.importKey("raw", aes as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { vid: hex(vid), vauth: hex(vauth), chave, chaveCrua: paraB64(aes) };
}

export async function chaveDeCrua(chaveCrua: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", deB64(chaveCrua) as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

/* ------------------------------------------------------------- senha fraca */
export function senhaFraca(senha: string): string | null {
  if (senha.length < SENHA_MIN) return `Use pelo menos ${SENHA_MIN} caracteres (uma frase é ótima).`;
  if (/^(.)\1+$/.test(senha) || /^(?:0123456789|123456789|abcdefghij)/i.test(senha)) return "Senha previsível demais.";
  return null;
}

/* ------------------------------------------------------------- cifra AES-GCM */
export async function cifrar(chave: CryptoKey, texto: string): Promise<{ iv: string; carga: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, enc.encode(texto));
  return { iv: paraB64(iv), carga: paraB64(c) };
}

export async function decifrar(chave: CryptoKey, iv: string, carga: string): Promise<string> {
  const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) as BufferSource }, chave, deB64(carga) as BufferSource);
  return new TextDecoder().decode(p);
}

/** Embrulha (cifra) a semente com a chave da senha, para guardar no índice. */
export async function embrulharSemente(wrap: CryptoKey, semente: Uint8Array): Promise<{ iv: string; carga: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, wrap, semente as BufferSource);
  return { iv: paraB64(iv), carga: paraB64(c) };
}

export async function desembrulharSemente(wrap: CryptoKey, iv: string, carga: string): Promise<Uint8Array> {
  const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) as BufferSource }, wrap, deB64(carga) as BufferSource);
  return new Uint8Array(p);
}

/* ------------------------------------------------------------- prova de trabalho (mineração) */
/** Conta quantos bits zero há no começo do hash. */
export function bitsZero(hash: Uint8Array): number {
  let n = 0;
  for (const byte of hash) {
    if (byte === 0) {
      n += 8;
      continue;
    }
    for (let m = 7; m >= 0; m--) {
      if (byte & (1 << m)) return n;
      n++;
    }
    break;
  }
  return n;
}

const preimagem = (id: string, p: string, b: number, n: number) => enc.encode(`${id}:${p}:${b}:${n}`);

/**
 * Minera uma prova de trabalho que amarra o pedido ao endereço e ao momento. Roda no navegador antes de cada chamada.
 * Usa SHA-256 síncrono (centenas de milhares de hashes por segundo) e cede a vez à tela de tempos em tempos.
 */
export async function minerar(id: string, dificuldade = DIFICULDADE_POW): Promise<Prova> {
  const p = b64urlDe(crypto.getRandomValues(new Uint8Array(8)));
  const b = Math.floor(Date.now() / POW_JANELA_MS);
  for (let n = 0; n < 1e9; n++) {
    if (bitsZero(sha256Sync(preimagem(id, p, b, n))) >= dificuldade) return { p, b, n };
    if ((n & 0x3fff) === 0x3fff) await new Promise((r) => setTimeout(r, 0));
  }
  throw new Error("Não consegui concluir a prova de trabalho.");
}

/** Confere a prova no servidor: balde de tempo recente e dificuldade atingida. Um único SHA-256. */
export async function provaValida(id: string, prova: Prova, agora = Date.now(), dificuldade = DIFICULDADE_POW): Promise<boolean> {
  const baldeAgora = Math.floor(agora / POW_JANELA_MS);
  if (Math.abs(baldeAgora - prova.b) > 1) return false;
  return bitsZero(sha256Sync(preimagem(id, prova.p, prova.b, prova.n))) >= dificuldade;
}

/* ------------------------------------------------------------- servidor */
/** A prova de posse já é um segredo aleatório de 256 bits, então SHA-256 basta para guardá-la. */
export async function sha256Hex(texto: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(texto)));
}

/** Compara em tempo constante (para não vazar por tempo quantos caracteres batem). */
export function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/* ------------------------------------------------------------- v1 (só leitura, para migração) */
/** Deriva as chaves do cofre v1 (PBKDF2-SHA-512). Usado apenas para ler um cofre antigo e migrá-lo. */
export async function derivarChavesV1(nome: string, senha: string, voltas = 210_000): Promise<{ id: string; auth: string; chave: CryptoKey }> {
  const sal = await crypto.subtle.digest("SHA-256", enc.encode(`maximus-cofre-v1:${nome.trim().toLowerCase()}`));
  const base = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const mestre = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-512", salt: sal, iterations: voltas }, base, 256);
  const hk = await crypto.subtle.importKey("raw", mestre, "HKDF", false, ["deriveBits"]);
  const parte = (info: string) => crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(info) }, hk, 256);
  const [id, auth, k] = await Promise.all([parte("id"), parte("auth"), parte("aes")]);
  const chave = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { id: hex(id), auth: hex(auth), chave };
}
