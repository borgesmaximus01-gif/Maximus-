/**
 * Acesso privado ao site (autenticação NO SERVIDOR). Desligado por padrão para não derrubar quem já usa o site;
 * ligue com MAXIMUS_ACESSO=privado. Ligado: toda página e API exige a sessão do dono, senão 401 (API) ou redirecionamento a /acesso.
 * Falha fechada: ligado sem MAXIMUS_DONO_TOKEN (>=16) e MAXIMUS_SESSAO_SEGREDO (>=16) → 503 em tudo.
 * Sessão = cookie HttpOnly/Secure/SameSite=Strict "maximus_sessao" = <expira>.<HMAC-SHA256(expira)>, 12 h.
 * Cloudflare Access (ou outro provedor de identidade) continua sendo a camada recomendada na frente; isto é a defesa própria do app.
 */
export const COOKIE = "maximus_sessao";
export const DURACAO_S = 12 * 3600;
const enc = new TextEncoder();

export type Modo = "aberto" | "privado" | "mal-configurado";
export function modo(env: Record<string, string | undefined> = process.env): Modo {
  if (env.MAXIMUS_ACESSO !== "privado") return "aberto";
  return (env.MAXIMUS_DONO_TOKEN ?? "").length >= 16 && (env.MAXIMUS_SESSAO_SEGREDO ?? "").length >= 16 ? "privado" : "mal-configurado";
}

async function hmac(segredo: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", enc.encode(segredo), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", k, enc.encode(msg)))).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const igual = (a: string, b: string) => {
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
};

export const tokenConfere = (dado: string, esperado: string) => esperado.length >= 16 && igual(dado, esperado);

export async function criarSessao(segredo: string, agora = Date.now()): Promise<string> {
  const exp = String(Math.floor(agora / 1000) + DURACAO_S);
  return `${exp}.${await hmac(segredo, `sessao|${exp}`)}`;
}
export async function sessaoValida(valor: string | undefined | null, segredo: string, agora = Date.now()): Promise<boolean> {
  if (!valor || segredo.length < 16) return false;
  const m = /^(\d{10})\.([0-9a-f]{64})$/.exec(valor);
  if (!m || Number(m[1]) * 1000 < agora) return false;
  return igual(m[2], await hmac(segredo, `sessao|${m[1]}`));
}
/** Caminhos que ficam abertos mesmo no modo privado: a tela de acesso, o login e os arquivos estáticos do Next. */
export const caminhoLivre = (p: string) => p === "/acesso" || p === "/api/acesso" || p.startsWith("/_next/") || p === "/favicon.ico" || p === "/icon.svg";
