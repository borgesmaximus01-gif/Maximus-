import { z } from "./zod";

/**
 * Credenciais das conexões, guardadas só neste navegador (localStorage), validadas ao ler.
 * Nunca entram no backup nem no cofre: cada aparelho conecta por conta própria.
 */
const CHAVE = "maximus.conexoes.v1";
const token = z.string().min(8).max(4096).regex(/^[\w.\-~+/=]+$/);
const clientId = z.string().min(8).max(200).regex(/^[\w.\-]+$/);

const Conexoes = z
  .object({
    spotify: z.object({ clientId, access: token.optional(), refresh: token.optional(), expira: z.number().int().optional() }).strict().optional(),
    google: z.object({ clientId, access: token.optional(), expira: z.number().int().optional() }).strict().optional(),
    youtube: z.object({ chave: z.string().regex(/^[A-Za-z0-9_-]{20,80}$/) }).strict().optional(),
    pc: z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{16,128}$/), porta: z.number().int().min(1024).max(65535) }).strict().optional(),
    cofre: z
      .object({
        nome: z.string().min(1).max(80),
        vid: z.string().regex(/^[0-9a-f]{64}$/),
        vauth: z.string().regex(/^[0-9a-f]{64}$/),
        chaveCrua: z.string().regex(/^[A-Za-z0-9+/]{43}=$/),
        versao: z.number().int().min(0),
        auto: z.boolean(),
        ultima: z.number().int().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();
export type Conexoes = z.infer<typeof Conexoes>;

export function lerConexoes(): Conexoes {
  if (typeof localStorage === "undefined") return {};
  try {
    const p = Conexoes.safeParse(JSON.parse(localStorage.getItem(CHAVE) ?? "{}"));
    return p.success ? p.data : {};
  } catch {
    return {};
  }
}

export function salvarConexoes(c: Conexoes) {
  const p = Conexoes.safeParse(c);
  if (p.success) localStorage.setItem(CHAVE, JSON.stringify(p.data));
}

export function mudarConexoes(f: (c: Conexoes) => Conexoes): Conexoes {
  const novo = f(lerConexoes());
  salvarConexoes(novo);
  return novo;
}

export const validarConexoes = (x: unknown) => Conexoes.safeParse(x).success;

/** Endereço de retorno dos logins (precisa ser cadastrado igualzinho no Spotify e no Google). */
export const retorno = () => `${location.origin}/conectar`;

/** Estado aleatório do login, guardado na aba, para recusar retornos que não começamos. */
export function novoEstado(servico: "spotify" | "google"): string {
  const s = `${servico}.${[...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
  sessionStorage.setItem("maximus.oauth.estado", s);
  return s;
}
export function conferirEstado(recebido: string | null): "spotify" | "google" | null {
  const esperado = sessionStorage.getItem("maximus.oauth.estado");
  sessionStorage.removeItem("maximus.oauth.estado");
  if (!recebido || !esperado || recebido !== esperado) return null;
  return recebido.startsWith("spotify.") ? "spotify" : recebido.startsWith("google.") ? "google" : null;
}

/** Só imagens https de hosts conhecidos entram na tela (capas e miniaturas). */
export function imagemSegura(url: unknown, hosts: string[]): string | undefined {
  if (typeof url !== "string") return undefined;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && hosts.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`)) ? u.href : undefined;
  } catch {
    return undefined;
  }
}
