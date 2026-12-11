import { z } from "./zod";

/**
 * Cofre do MAXIMUS: sincroniza os seus dados entre computador e celular sem que o servidor consiga lê-los.
 *
 * No navegador: nome do cofre + senha -> PBKDF2-SHA-512 (210 mil voltas, o mínimo recomendado pela OWASP) -> três chaves (HKDF):
 *   - id: endereço do cofre (hash de 256 bits, não revela o nome)
 *   - auth: prova de posse; o servidor guarda só o SHA-256 dela
 *   - chave AES-GCM 256: cifra os dados antes de sair do navegador
 * O servidor recebe só id, auth e o texto cifrado. Sem a senha, ninguém (nem o dono do servidor) lê o cofre.
 */
export const COFRE_LIMITE = 3_000_000; // bytes de texto cifrado em base64
export const SENHA_MIN = 12;

const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const b64 = (max: number) => z.string().max(max).regex(/^[A-Za-z0-9+/]+={0,2}$/);

export const PedidoCofre = z.discriminatedUnion("op", [
  z.object({ op: z.literal("ler"), id: hex64, auth: hex64 }).strict(),
  z
    .object({
      op: z.literal("gravar"),
      id: hex64,
      auth: hex64,
      iv: b64(24),
      dados: b64(COFRE_LIMITE),
      versaoAnterior: z.number().int().min(0).max(1e9),
    })
    .strict(),
]);
export type PedidoCofre = z.infer<typeof PedidoCofre>;

export const RegistroCofre = z
  .object({
    v: z.literal(1),
    authHash: hex64,
    iv: b64(24),
    dados: b64(COFRE_LIMITE),
    versao: z.number().int().min(1),
    atualizado: z.number().int(),
  })
  .strict();
export type RegistroCofre = z.infer<typeof RegistroCofre>;

/* ------------------------------------------------------------- navegador */
const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
const paraB64 = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s);
};
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

export type ChavesCofre = { id: string; auth: string; chave: CryptoKey; chaveCrua: string };

export function senhaFraca(senha: string): string | null {
  if (senha.length < SENHA_MIN) return `Use pelo menos ${SENHA_MIN} caracteres (uma frase é ótima).`;
  if (/^(.)\1+$/.test(senha) || /^(?:0123456789|123456789|abcdefghij)/i.test(senha)) return "Senha previsível demais.";
  return null;
}

export async function derivarChaves(nome: string, senha: string, voltas = 210_000): Promise<ChavesCofre> {
  const sal = await crypto.subtle.digest("SHA-256", enc.encode(`maximus-cofre-v1:${nome.trim().toLowerCase()}`));
  const base = await crypto.subtle.importKey("raw", enc.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const mestre = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-512", salt: sal, iterations: voltas }, base, 256);
  const hk = await crypto.subtle.importKey("raw", mestre, "HKDF", false, ["deriveBits"]);
  const parte = (info: string) => crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: new Uint8Array(32), info: enc.encode(info) }, hk, 256);
  const [id, auth, k] = await Promise.all([parte("id"), parte("auth"), parte("aes")]);
  const chave = await crypto.subtle.importKey("raw", k, "AES-GCM", false, ["encrypt", "decrypt"]);
  return { id: hex(id), auth: hex(auth), chave, chaveCrua: paraB64(k) };
}

export async function chavesDeSalvas(s: { id: string; auth: string; chaveCrua: string }): Promise<ChavesCofre> {
  const chave = await crypto.subtle.importKey("raw", deB64(s.chaveCrua), "AES-GCM", false, ["encrypt", "decrypt"]);
  return { ...s, chave };
}

export async function cifrar(chave: CryptoKey, texto: string): Promise<{ iv: string; dados: string }> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, chave, enc.encode(texto));
  return { iv: paraB64(iv), dados: paraB64(c) };
}

export async function decifrar(chave: CryptoKey, iv: string, dados: string): Promise<string> {
  const p = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(iv) }, chave, deB64(dados));
  return new TextDecoder().decode(p);
}

/* ------------------------------------------------------------- servidor */
/** A prova de posse já é um segredo aleatório de 256 bits (não é senha), então SHA-256 basta para guardá-la. */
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
