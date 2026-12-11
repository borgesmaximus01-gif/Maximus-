import { imagemSegura, lerConexoes, mudarConexoes, novoEstado, retorno } from "./conexoes";

/**
 * Spotify pela Web API com login PKCE (sem segredo no servidor).
 * Você cria um app em developer.spotify.com, cadastra o endereço de retorno <site>/conectar e cola o Client ID.
 * Ler o que está tocando funciona em qualquer conta; tocar, pausar e pular exigem Spotify Premium (regra do Spotify).
 */
export const ESCOPOS_SPOTIFY = ["user-read-currently-playing", "user-read-playback-state", "user-modify-playback-state", "playlist-read-private", "user-read-recently-played"];
const CONTAS = "https://accounts.spotify.com";
const API = "https://api.spotify.com/v1";
const HOSTS_IMG = ["scdn.co", "spotifycdn.com"];

const b64url = (b: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(b instanceof Uint8Array ? b : new Uint8Array(b))))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

export async function pkce(): Promise<{ verificador: string; desafio: string }> {
  const verificador = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const desafio = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verificador)));
  return { verificador, desafio };
}

export function urlLoginSpotify(clientId: string, desafio: string, estado: string, redirect: string): string {
  const u = new URL(`${CONTAS}/authorize`);
  u.search = new URLSearchParams({ response_type: "code", client_id: clientId, scope: ESCOPOS_SPOTIFY.join(" "), code_challenge_method: "S256", code_challenge: desafio, redirect_uri: redirect, state: estado }).toString();
  return u.href;
}

export async function entrarSpotify(clientId: string) {
  const { verificador, desafio } = await pkce();
  sessionStorage.setItem("maximus.spotify.verificador", verificador);
  mudarConexoes((c) => ({ ...c, spotify: { clientId } }));
  location.assign(urlLoginSpotify(clientId, desafio, novoEstado("spotify"), retorno()));
}

type Token = { access_token: string; refresh_token?: string; expires_in: number };
async function pedirToken(corpo: Record<string, string>): Promise<Token> {
  const r = await fetch(`${CONTAS}/api/token`, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(corpo) });
  if (!r.ok) throw new Error("O Spotify recusou o login.");
  const t = (await r.json()) as Token;
  if (typeof t.access_token !== "string" || typeof t.expires_in !== "number") throw new Error("Resposta inesperada do Spotify.");
  return t;
}

/** Chamado na página /conectar com o ?code= que o Spotify devolveu. */
export async function concluirSpotify(code: string) {
  const c = lerConexoes().spotify;
  const verificador = sessionStorage.getItem("maximus.spotify.verificador");
  sessionStorage.removeItem("maximus.spotify.verificador");
  if (!c || !verificador) throw new Error("Login do Spotify não foi iniciado aqui.");
  const t = await pedirToken({ grant_type: "authorization_code", code, redirect_uri: retorno(), client_id: c.clientId, code_verifier: verificador });
  mudarConexoes((x) => ({ ...x, spotify: { clientId: c.clientId, access: t.access_token, refresh: t.refresh_token, expira: Date.now() + t.expires_in * 1000 } }));
}

async function acesso(): Promise<string> {
  const c = lerConexoes().spotify;
  if (!c?.access) throw new Error("Spotify não conectado.");
  if (c.expira && Date.now() < c.expira - 60_000) return c.access;
  if (!c.refresh) throw new Error("A sessão do Spotify expirou. Conecte de novo.");
  const t = await pedirToken({ grant_type: "refresh_token", refresh_token: c.refresh, client_id: c.clientId });
  mudarConexoes((x) => ({ ...x, spotify: { clientId: c.clientId, access: t.access_token, refresh: t.refresh_token ?? c.refresh, expira: Date.now() + t.expires_in * 1000 } }));
  return t.access_token;
}

async function api(caminho: string, init: RequestInit = {}): Promise<unknown> {
  const r = await fetch(`${API}${caminho}`, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${await acesso()}`, ...(init.body ? { "Content-Type": "application/json" } : {}) } });
  if (r.status === 204) return null;
  if (r.status === 403) throw new Error("O Spotify só deixa controlar a música em conta Premium.");
  if (r.status === 404) throw new Error("Nenhum aparelho do Spotify ativo. Abra o Spotify no PC ou no celular e toque algo uma vez.");
  if (!r.ok) throw new Error(`O Spotify respondeu ${r.status}.`);
  return r.headers.get("content-type")?.includes("json") ? r.json() : null;
}

export type Faixa = { uri: string; nome: string; artistas: string; capa?: string };
export type Tocando = { faixa: Faixa; tocando: boolean; progresso: number; duracao: number } | null;

const ehUri = (u: unknown, tipo: string): u is string => typeof u === "string" && new RegExp(`^spotify:${tipo}:[A-Za-z0-9]{10,40}$`).test(u);
const texto = (x: unknown, max = 120) => (typeof x === "string" ? x.slice(0, max) : "");

/** Converte um item de faixa da API para só o que a tela usa, descartando o que não confere. */
export function lerFaixa(t: unknown): Faixa | null {
  const o = t as { uri?: unknown; name?: unknown; artists?: { name?: unknown }[]; album?: { images?: { url?: unknown }[] } } | null;
  if (!o || !ehUri(o.uri, "track")) return null;
  return {
    uri: o.uri,
    nome: texto(o.name),
    artistas: Array.isArray(o.artists) ? o.artists.map((a) => texto(a?.name, 60)).filter(Boolean).join(", ").slice(0, 160) : "",
    capa: imagemSegura(o.album?.images?.at(-1)?.url ?? o.album?.images?.[0]?.url, HOSTS_IMG),
  };
}

export async function tocandoAgora(): Promise<Tocando> {
  const r = (await api("/me/player/currently-playing")) as { item?: unknown; is_playing?: boolean; progress_ms?: number } | null;
  const faixa = r ? lerFaixa(r.item) : null;
  if (!r || !faixa) return null;
  const dur = (r.item as { duration_ms?: number }).duration_ms ?? 0;
  return { faixa, tocando: Boolean(r.is_playing), progresso: r.progress_ms ?? 0, duracao: dur };
}

export const tocar = (uris?: string[]) => api("/me/player/play", { method: "PUT", body: uris ? JSON.stringify({ uris: uris.filter((u) => ehUri(u, "track")).slice(0, 50) }) : undefined });
export const tocarLista = (uri: string) => (ehUri(uri, "playlist") ? api("/me/player/play", { method: "PUT", body: JSON.stringify({ context_uri: uri }) }) : Promise.reject(new Error("Lista inválida.")));
export const pausar = () => api("/me/player/pause", { method: "PUT" });
export const proxima = () => api("/me/player/next", { method: "POST" });
export const anterior = () => api("/me/player/previous", { method: "POST" });

export async function buscarFaixas(q: string): Promise<Faixa[]> {
  const termo = q.trim().slice(0, 100);
  if (!termo) return [];
  const r = (await api(`/search?${new URLSearchParams({ q: termo, type: "track", limit: "8" })}`)) as { tracks?: { items?: unknown[] } };
  return (r?.tracks?.items ?? []).map(lerFaixa).filter((x): x is Faixa => x !== null);
}

export type Lista = { uri: string; nome: string; capa?: string };
export async function minhasListas(): Promise<Lista[]> {
  const r = (await api("/me/playlists?limit=20")) as { items?: { uri?: unknown; name?: unknown; images?: { url?: unknown }[] }[] };
  return (r?.items ?? []).filter((p) => ehUri(p?.uri, "playlist")).map((p) => ({ uri: p.uri as string, nome: texto(p.name), capa: imagemSegura(p.images?.[0]?.url, HOSTS_IMG) }));
}

export const sairSpotify = () => mudarConexoes((c) => ({ ...c, spotify: c.spotify ? { clientId: c.spotify.clientId } : undefined }));
export const spotifyConectado = () => Boolean(lerConexoes().spotify?.access);
