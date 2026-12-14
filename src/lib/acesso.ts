/**
 * Portão de acesso do dono (Estatuto §61, achado S-01).
 *
 * Sem este portão qualquer cliente da internet pode usar as rotas de IA e gastar as cotas do dono: a checagem de origem não é autenticação.
 * Ativa-se com a variável `MAXIMUS_ACESSO` (a senha do dono, mínimo de 16 caracteres) no servidor. Sem ela o portão fica DESLIGADO (o app continua
 * abrindo como antes) e `estadoDoPortao()` diz isso, para o aviso na tela e nos relatórios. Com ela, toda página e toda rota exigem uma sessão.
 *
 * Sessão: cookie `maximus_sessao` = `v1.<expira em s>.<época>.<HMAC-SHA-256>`; a chave do HMAC deriva da senha e da época. Mudar a senha ou
 * `MAXIMUS_ACESSO_EPOCA` revoga TODAS as sessões na hora (botão de emergência sem banco de dados). Só Web Crypto: roda no proxy e no Node.
 */

export const COOKIE_SESSAO = "maximus_sessao";
export const DURACAO_SESSAO_S = 7 * 24 * 3600;
export const SENHA_MIN = 16;

export type Ambiente = Record<string, string | undefined>;
export type EstadoPortao = { ativo: boolean; motivo: "ativo" | "desligado" | "senha-curta" };

const enc = new TextEncoder();

export function estadoDoPortao(env: Ambiente = process.env): EstadoPortao {
  const s = env.MAXIMUS_ACESSO ?? "";
  if (!s) return { ativo: false, motivo: "desligado" };
  // Senha curta: o portão fecha tudo mesmo assim (falha segura): ninguém entra até o dono corrigir.
  if (s.length < SENHA_MIN) return { ativo: true, motivo: "senha-curta" };
  return { ativo: true, motivo: "ativo" };
}

const b64u = (b: ArrayBuffer | Uint8Array) => {
  const u = b instanceof Uint8Array ? b : new Uint8Array(b);
  let s = "";
  for (const x of u) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

/** Comparação em tempo constante de textos de qualquer tamanho (compara os resumos). */
export async function iguaisSeguro(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([crypto.subtle.digest("SHA-256", enc.encode(a)), crypto.subtle.digest("SHA-256", enc.encode(b))]);
  const u = new Uint8Array(x);
  const v = new Uint8Array(y);
  let d = 0;
  for (let i = 0; i < u.length; i++) d |= u[i] ^ v[i];
  return d === 0;
}

async function chave(env: Ambiente): Promise<CryptoKey> {
  const base = `maximus-sessao|${env.MAXIMUS_ACESSO_EPOCA ?? "0"}|${env.MAXIMUS_ACESSO ?? ""}`;
  const material = await crypto.subtle.digest("SHA-256", enc.encode(base));
  return crypto.subtle.importKey("raw", material, { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

async function assinar(carga: string, env: Ambiente): Promise<string> {
  return b64u(await crypto.subtle.sign("HMAC", await chave(env), enc.encode(carga)));
}

/** Confere a senha digitada. Portão desligado ou com senha curta nunca autentica. */
export async function senhaConfere(digitada: string, env: Ambiente = process.env): Promise<boolean> {
  const e = estadoDoPortao(env);
  if (!e.ativo || e.motivo !== "ativo") return false;
  return iguaisSeguro(digitada.normalize("NFC"), (env.MAXIMUS_ACESSO ?? "").normalize("NFC"));
}

export async function criarSessao(env: Ambiente = process.env, agoraMs = Date.now()): Promise<string> {
  const exp = Math.floor(agoraMs / 1000) + DURACAO_SESSAO_S;
  const carga = `v1.${exp}.${env.MAXIMUS_ACESSO_EPOCA ?? "0"}`;
  return `${carga}.${await assinar(carga, env)}`;
}

export async function sessaoValida(valor: string | undefined, env: Ambiente = process.env, agoraMs = Date.now()): Promise<boolean> {
  if (!valor || valor.length > 200) return false;
  const e = estadoDoPortao(env);
  if (!e.ativo || e.motivo !== "ativo") return false;
  const p = valor.split(".");
  if (p.length !== 4 || p[0] !== "v1") return false;
  const exp = Number(p[1]);
  if (!Number.isInteger(exp) || exp * 1000 < agoraMs) return false;
  if (p[2] !== (env.MAXIMUS_ACESSO_EPOCA ?? "0")) return false;
  return iguaisSeguro(p[3], await assinar(`${p[0]}.${p[1]}.${p[2]}`, env));
}

/**
 * Caminhos que ficam abertos sem sessão: a tela de entrada, o ato de entrar, a API compatível com a da OpenAI (que tem a própria chave Bearer e fica
 * desligada sem MAXIMUS_API_KEY) e o health check mínimo (só diz "ok" e a versão; o detalhe exige a chave da API).
 */
export const CAMINHOS_ABERTOS = ["/acesso", "/api/acesso", "/api/v1", "/api/saude"] as const;
export const caminhoAberto = (p: string) => CAMINHOS_ABERTOS.some((c) => p === c || p.startsWith(`${c}/`));

export function cookieDeSessao(valor: string, producao: boolean): string {
  return `${COOKIE_SESSAO}=${valor}; Path=/; Max-Age=${DURACAO_SESSAO_S}; HttpOnly; SameSite=Strict${producao ? "; Secure" : ""}`;
}
export const cookieEncerrado = (producao: boolean) => `${COOKIE_SESSAO}=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict${producao ? "; Secure" : ""}`;
