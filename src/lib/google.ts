import { imagemSegura, lerConexoes, mudarConexoes, novoEstado, retorno } from "./conexoes";

/**
 * Conta Google (YouTube) pelo fluxo oficial para apps que rodam no navegador: o token volta no fragmento (#) do
 * endereço de retorno, vale 1 hora e nunca passa pelo servidor do MAXIMUS. Só leitura do YouTube.
 * Você cria um "ID do cliente OAuth" do tipo "Aplicativo da Web" no Google Cloud, cadastra a origem e
 * o retorno <site>/conectar, ativa a "YouTube Data API v3" e cola o Client ID.
 */
export const ESCOPOS_GOOGLE = ["https://www.googleapis.com/auth/youtube.readonly"];
/** Escopos extras, só leitura, pedidos apenas quando o dono marca "trazer minhas coisas" (Gmail, Agenda, Drive). */
export const ESCOPOS_MINHAS_COISAS = ["https://www.googleapis.com/auth/gmail.readonly", "https://www.googleapis.com/auth/calendar.readonly", "https://www.googleapis.com/auth/drive.readonly"];
const API = "https://www.googleapis.com/youtube/v3";
const HOSTS_IMG = ["ytimg.com", "ggpht.com", "googleusercontent.com"];

export function urlLoginGoogle(clientId: string, estado: string, redirect: string, minhasCoisas = false): string {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.search = new URLSearchParams({ client_id: clientId, redirect_uri: redirect, response_type: "token", scope: [...ESCOPOS_GOOGLE, ...(minhasCoisas ? ESCOPOS_MINHAS_COISAS : [])].join(" "), include_granted_scopes: "true", state: estado, prompt: "select_account" }).toString();
  return u.href;
}

export function entrarGoogle(clientId: string, minhasCoisas = false) {
  mudarConexoes((c) => ({ ...c, google: { clientId } }));
  location.assign(urlLoginGoogle(clientId, novoEstado("google"), retorno(), minhasCoisas));
}

/** Lê o fragmento devolvido pelo Google. */
export function lerRetornoGoogle(hash: string): { access: string; expira: number; estado: string | null } | null {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const access = p.get("access_token");
  const exp = Number(p.get("expires_in"));
  if (!access || !/^[\w.\-~+/=]{8,4096}$/.test(access) || !Number.isFinite(exp) || exp <= 0) return null;
  return { access, expira: Date.now() + Math.min(exp, 7200) * 1000, estado: p.get("state") };
}

export function concluirGoogle(access: string, expira: number) {
  const c = lerConexoes().google;
  if (!c) throw new Error("Login do Google não foi iniciado aqui.");
  mudarConexoes((x) => ({ ...x, google: { clientId: c.clientId, access, expira } }));
}

async function api(caminho: string): Promise<unknown> {
  const c = lerConexoes().google;
  if (!c?.access) throw new Error("Conta Google não conectada.");
  if (c.expira && Date.now() > c.expira - 30_000) throw new Error("A sessão do Google expirou (vale 1 hora). Conecte de novo.");
  const r = await fetch(`${API}${caminho}`, { headers: { Authorization: `Bearer ${c.access}` } });
  if (r.status === 401) throw new Error("A sessão do Google expirou. Conecte de novo.");
  if (r.status === 403) throw new Error("O Google recusou: ative a YouTube Data API v3 no seu projeto ou espere a cota renovar.");
  if (!r.ok) throw new Error(`O YouTube respondeu ${r.status}.`);
  return r.json();
}

export type Video = { id: string; titulo: string; canal: string; miniatura?: string };
const idValido = (x: unknown): x is string => typeof x === "string" && /^[A-Za-z0-9_-]{11}$/.test(x);
const txt = (x: unknown, max = 140) => (typeof x === "string" ? x.slice(0, max) : "");

/** Converte um item da API (busca, curtidos) no que a tela usa, descartando o que não confere. */
export function lerVideo(item: unknown): Video | null {
  const o = item as { id?: unknown; snippet?: { title?: unknown; channelTitle?: unknown; thumbnails?: Record<string, { url?: unknown }> }; contentDetails?: { videoId?: unknown } } | null;
  if (!o) return null;
  const id = typeof o.id === "object" && o.id ? (o.id as { videoId?: unknown }).videoId : (o.contentDetails?.videoId ?? o.id);
  if (!idValido(id)) return null;
  const t = o.snippet?.thumbnails;
  return { id, titulo: txt(o.snippet?.title), canal: txt(o.snippet?.channelTitle, 80), miniatura: imagemSegura(t?.medium?.url ?? t?.default?.url, HOSTS_IMG) };
}

export async function buscarVideos(q: string): Promise<Video[]> {
  const termo = q.trim().slice(0, 100);
  if (!termo) return [];
  const r = (await api(`/search?${new URLSearchParams({ part: "snippet", type: "video", maxResults: "8", q: termo, safeSearch: "moderate" })}`)) as { items?: unknown[] };
  return (r.items ?? []).map(lerVideo).filter((v): v is Video => v !== null);
}

export async function curtidos(): Promise<Video[]> {
  const r = (await api(`/videos?${new URLSearchParams({ part: "snippet", myRating: "like", maxResults: "8" })}`)) as { items?: unknown[] };
  return (r.items ?? []).map(lerVideo).filter((v): v is Video => v !== null);
}

/** Player sem cookies de rastreio; o id já foi conferido. */
export const urlPlayer = (id: string) => (idValido(id) ? `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1` : "about:blank");

export const sairGoogle = () => mudarConexoes((c) => ({ ...c, google: c.google ? { clientId: c.google.clientId } : undefined }));
export const googleConectado = () => {
  const g = lerConexoes().google;
  return Boolean(g?.access && (!g.expira || Date.now() < g.expira));
};
