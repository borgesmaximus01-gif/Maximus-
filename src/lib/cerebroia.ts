import { z } from "./zod";

/**
 * "Cérebro de IA": o modelo de linguagem que responde qualquer pergunta.
 * Sem cartão de crédito: o usuário cria uma chave GRÁTIS num provedor da lista abaixo e cola em Conexões.
 * A chave fica só neste navegador (nunca no backup, no cofre ou no servidor) e viaja, por requisição, nos
 * cabeçalhos abaixo. Os endereços dos provedores são fixos aqui: o navegador escolhe pelo nome, nunca envia URL.
 */
export const H_PROV = "x-maximus-ia";
export const H_MODELO = "x-maximus-modelo";
export const H_CHAVE = "x-maximus-chave";
/** Valor no lugar da chave para provedores abertos, que não pedem chave nenhuma. Nunca vai como Authorization. */
export const SEM_CHAVE = "sem-chave-aberta";

type Sugestao = { id: string; rotulo: string; params: string; principal?: boolean };

/** Provedores com plano grátis aceitos pelo MAXIMUS. Cerebras fica de fora: deixou de ter plano grátis contínuo (só crédito de teste). */
export const PROV_IDS = ["openrouter", "nvidia", "groq", "gemini", "cloudflare", "mistral", "kaggle", "aberta"] as const;
export const PROVEDORES = {
  openrouter: {
    nome: "OpenRouter (grátis, com Nemotron)",
    base: "https://openrouter.ai/api/v1",
    modelo: "nvidia/nemotron-3-ultra-550b-a55b:free",
    sugestoes: [
      { id: "nvidia/nemotron-3-ultra-550b-a55b:free", rotulo: "Nemotron 3 Ultra", params: "550B (55B ativos)", principal: true },
      { id: "nvidia/nemotron-3-super-120b-a12b:free", rotulo: "Nemotron 3 Super", params: "120B (12B ativos)" },
      { id: "inclusionai/ling-2.6-1t:free", rotulo: "Ling 2.6", params: "1T (1 trilhão)" },
      { id: "moonshotai/kimi-k2:free", rotulo: "Kimi K2", params: "1T (32B ativos)" },
      { id: "openai/gpt-oss-120b:free", rotulo: "GPT-OSS", params: "120B, raciocina" },
      { id: "moonshotai/kimi-k2-thinking", rotulo: "Kimi K2 Thinking (pago, centavos)", params: "1T (32B ativos), raciocina" },
      { id: "moonshotai/kimi-k3", rotulo: "Kimi K3 (pago, centavos)", params: "2,8T (2,8 trilhões), o maior aberto" },
      { id: "deepseek/deepseek-v4-pro-0813", rotulo: "DeepSeek V4 Pro (pago, centavos)", params: "cerca de 1,6T" },
      { id: "nvidia/nemotron-3.5-lightning:free", rotulo: "Nemotron 3.5 Lightning", params: "30B (3B ativos), rápido" },
      { id: "openai/gpt-oss-120b:free", rotulo: "GPT-OSS", params: "120B, raciocina" },
      { id: "openai/gpt-oss-20b:free", rotulo: "GPT-OSS", params: "20B, rápido" },
      { id: "qwen/qwen3-coder:free", rotulo: "Qwen3 Coder", params: "código" },
      { id: "qwen/qwen3.8-27b:free", rotulo: "Qwen 3.8", params: "27B, 262K de contexto" },
      { id: "google/gemma-4-31b-it:free", rotulo: "Gemma 4", params: "31B" },
      { id: "openrouter/free", rotulo: "Qualquer modelo grátis do momento", params: "varia" },
    ] as Sugestao[],
    onde: "https://openrouter.ai/keys",
  },
  nvidia: {
    nome: "NVIDIA (Nemotron e Kimi direto)",
    base: "https://integrate.api.nvidia.com/v1",
    modelo: "nvidia/nemotron-3-ultra-550b-a55b",
    sugestoes: [
      { id: "nvidia/nemotron-3-ultra-550b-a55b", rotulo: "Nemotron 3 Ultra", params: "550B (55B ativos)", principal: true },
      { id: "nvidia/nemotron-3-super-120b-a12b", rotulo: "Nemotron 3 Super", params: "120B (12B ativos)" },
      { id: "openai/gpt-oss-120b", rotulo: "GPT-OSS", params: "120B, raciocina" },
      { id: "moonshotai/kimi-k2-instruct", rotulo: "Kimi K2", params: "1T (32B ativos)" },
      { id: "deepseek-ai/deepseek-v4-pro-0813", rotulo: "DeepSeek V4 Pro", params: "cerca de 1,6T (pode travar no plano grátis)" },
      { id: "moonshotai/kimi-k3", rotulo: "Kimi K3", params: "2,8T (a NVIDIA avisa que pode sair do ar)" },
      { id: "moonshotai/kimi-k2-thinking", rotulo: "Kimi K2 Thinking", params: "1T (32B ativos), raciocina" },
      { id: "nvidia/nemotron-3-nano-30b-a3b", rotulo: "Nemotron 3 Nano", params: "30B (3B ativos)" },
    ] as Sugestao[],
    onde: "https://build.nvidia.com/settings/api-keys",
  },
  groq: {
    nome: "Groq (muito rápido)",
    base: "https://api.groq.com/openai/v1",
    modelo: "openai/gpt-oss-120b",
    sugestoes: [
      { id: "openai/gpt-oss-120b", rotulo: "GPT-OSS", params: "120B, raciocina", principal: true },
      { id: "openai/gpt-oss-20b", rotulo: "GPT-OSS", params: "20B, rápido" },
      { id: "llama-3.3-70b-versatile", rotulo: "Llama 3.3", params: "70B" },
      { id: "qwen/qwen3-32b", rotulo: "Qwen3", params: "32B, raciocina" },
    ] as Sugestao[],
    onde: "https://console.groq.com/keys",
  },
  gemini: {
    nome: "Google Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    modelo: "gemini-flash-latest",
    sugestoes: [
      { id: "gemini-flash-latest", rotulo: "Gemini Flash", params: "o mais novo", principal: true },
      { id: "gemini-2.5-flash", rotulo: "Gemini 2.5 Flash", params: "raciocina" },
      { id: "gemini-2.5-flash-lite", rotulo: "Gemini 2.5 Flash-Lite", params: "leve" },
    ] as Sugestao[],
    onde: "https://aistudio.google.com/apikey",
  },
  cloudflare: {
    nome: "Cloudflare Workers AI (GPT-OSS e Kimi na borda)",
    /** O endereço leva o ID da conta: `baseEChave` monta. A chave é guardada como `ID_DA_CONTA:TOKEN`. */
    base: "https://api.cloudflare.com/client/v4/accounts/{conta}/ai/v1",
    modelo: "@cf/openai/gpt-oss-120b",
    sugestoes: [
      { id: "@cf/openai/gpt-oss-120b", rotulo: "GPT-OSS", params: "120B, raciocina", principal: true },
      { id: "@cf/openai/gpt-oss-20b", rotulo: "GPT-OSS", params: "20B, rápido" },
      { id: "@cf/moonshotai/kimi-k2.5", rotulo: "Kimi K2.5", params: "1T (a cota grátis é dividida entre todos os modelos)" },
      { id: "@cf/nvidia/nemotron-3-120b-a12b", rotulo: "Nemotron 3", params: "120B (12B ativos)" },
    ] as Sugestao[],
    onde: "https://dash.cloudflare.com/profile/api-tokens",
    dica: "ID_DA_CONTA:TOKEN (token com a permissão Workers AI)",
  },
  mistral: {
    nome: "Mistral (plano grátis)",
    base: "https://api.mistral.ai/v1",
    modelo: "mistral-large-latest",
    sugestoes: [
      { id: "mistral-large-latest", rotulo: "Mistral Large", params: "o maior da Mistral", principal: true },
      { id: "mistral-small-latest", rotulo: "Mistral Small", params: "rápido" },
      { id: "magistral-medium-latest", rotulo: "Magistral", params: "raciocina" },
    ] as Sugestao[],
    onde: "https://console.mistral.ai/api-keys",
    dica: "No plano grátis a Mistral pode usar as suas conversas para treinar modelos: não envie dados sensíveis.",
  },
  aberta: {
    nome: "IA aberta (sem chave, sem conta)",
    base: "https://text.pollinations.ai/openai",
    modelo: "openai",
    semChave: true,
    sugestoes: [
      { id: "openai", rotulo: "IA aberta", params: "modelo geral, sem chave", principal: true },
      { id: "openai-large", rotulo: "IA aberta (grande)", params: "mais forte, mais lenta" },
      { id: "mistral", rotulo: "Mistral aberto", params: "alternativa" },
    ] as Sugestao[],
    onde: "https://pollinations.ai",
  },
  kaggle: {
    nome: "Nó Kaggle (GPU grátis, modelos abertos)",
    /** O endereço do túnel muda a cada sessão: `baseEChave` monta a partir da chave `ENDEREÇO|TOKEN`. */
    base: "https://{no}.trycloudflare.com/v1",
    modelo: "gpt-oss-20b",
    sugestoes: [
      { id: "gpt-oss-20b", rotulo: "GPT-OSS", params: "20B, no seu nó Kaggle", principal: true },
      { id: "qwen3-30b-a3b", rotulo: "Qwen3", params: "30B (3B ativos), no seu nó Kaggle" },
      { id: "no-kaggle", rotulo: "O modelo que o nó estiver servindo", params: "o nome real aparece em Testar" },
    ] as Sugestao[],
    onde: "https://www.kaggle.com/settings",
    dica: "Cole ENDEREÇO|TOKEN (o notebook imprime os dois). Só funciona enquanto a sessão do Kaggle estiver ligada; se cair, outro modelo do conselho assume.",
  },
} as const;

const CONTA_CF = /^[0-9a-f]{32}$/i;
/**
 * Endereço e chave de fato de cada provedor. Só o Cloudflare precisa de tratamento: a chave vem como `ID_DA_CONTA:TOKEN`
 * (o ID tem de ser 32 hexadecimais, então nada além disso entra no endereço). `null`: chave fora do formato.
 */
export function baseEChave(prov: keyof typeof PROVEDORES, chave: string): { base: string; key: string } | null {
  if (prov === "kaggle") {
    const no = lerChaveKaggle(chave);
    return no ? { base: `${no.url}/v1`, key: no.token } : null;
  }
  if (prov !== "cloudflare") return { base: PROVEDORES[prov].base, key: chave };
  const i = chave.indexOf(":");
  const conta = chave.slice(0, i);
  const token = chave.slice(i + 1);
  if (i < 0 || !CONTA_CF.test(conta) || token.length < 8) return null;
  return { base: PROVEDORES.cloudflare.base.replace("{conta}", conta.toLowerCase()), key: token };
}

/**
 * Chave do nó Kaggle: `https://<nome>.trycloudflare.com|TOKEN`. O servidor vai ao endereço da chave, então o endereço é validado
 * com rigor (SSRF): só https, só um subdomínio de trycloudflare.com (ou um nome da lista MAXIMUS_KAGGLE_HOSTS), sem porta, usuário, caminho ou IP.
 */
const HOST_TUNEL = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+trycloudflare\.com$/;
export function lerChaveKaggle(chave: string): { url: string; token: string } | null {
  const i = chave.indexOf("|");
  if (i < 0) return null;
  const token = chave.slice(i + 1);
  if (!/^[A-Za-z0-9_-]{24,128}$/.test(token)) return null;
  let u: URL;
  try {
    u = new URL(chave.slice(0, i));
  } catch {
    return null;
  }
  const extra = (typeof process !== "undefined" ? process.env.MAXIMUS_KAGGLE_HOSTS : "")?.split(",").map((h) => h.trim().toLowerCase()).filter(Boolean) ?? [];
  const hostOk = HOST_TUNEL.test(u.hostname) || extra.includes(u.hostname);
  if (u.protocol !== "https:" || !hostOk || u.port || u.username || u.password || u.search || u.hash || (u.pathname !== "/" && u.pathname !== "")) return null;
  return { url: `https://${u.hostname}`, token };
}

/** Pedido de "pensar fundo" no formato de cada provedor. Se o provedor recusar, a chamada é refeita sem isso. */
export function extraRaciocinio(prov: keyof typeof PROVEDORES, modelo: string): Record<string, unknown> {
  if (prov === "openrouter") return { reasoning: { effort: "high" } };
  if (prov === "groq") return /gpt-oss/.test(modelo) ? { reasoning_effort: "high" } : {};
  if (prov === "gemini") return { reasoning_effort: "high" };
  if (prov === "cloudflare") return /gpt-oss/.test(modelo) ? { reasoning_effort: "high" } : {};
  return {};
}
export type ProvedorId = keyof typeof PROVEDORES;
export const ehProvedor = (x: unknown): x is ProvedorId => typeof x === "string" && Object.hasOwn(PROVEDORES, x);

const modelo = z.string().regex(/^[A-Za-z0-9@._:/-]{1,80}$/);
const chave = z.string().regex(/^[\x21-\x7e]{8,200}$/); // ASCII visível, sem espaço
export const Cerebro = z.object({ provedor: z.enum(PROV_IDS), modelo, chave }).strict();
export type Cerebro = z.infer<typeof Cerebro>;

/* ------------------------------------------------------------ armazenamento (navegador) */
const CHAVE_LS = "maximus.cerebro.v1";

export function lerCerebro(): Cerebro | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const p = Cerebro.safeParse(JSON.parse(localStorage.getItem(CHAVE_LS) ?? "null"));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
export function salvarCerebro(c: Cerebro): boolean {
  const p = Cerebro.safeParse(c);
  if (!p.success) return false;
  localStorage.setItem(CHAVE_LS, JSON.stringify(p.data));
  return true;
}
export function removerCerebro() {
  try {
    localStorage.removeItem(CHAVE_LS);
  } catch {
    /* ignore */
  }
}

/** Cabeçalhos que acompanham o pedido de conversa (vazio quando não há cérebro próprio). */
export function cabecalhosCerebro(): Record<string, string> {
  const c = lerCerebro();
  return c ? { [H_PROV]: c.provedor, [H_MODELO]: c.modelo, [H_CHAVE]: c.chave } : {};
}

/* ------------------------------------------------------------ servidor */
export type CerebroServidor = { base: string; model: string; key: string; proprio: boolean; extra: Record<string, unknown> };

/**
 * Lê o cérebro do usuário dos cabeçalhos. `null`: não enviou. `"invalido"`: enviou algo fora do formato.
 * O provedor é escolhido por nome numa lista fixa; a chave só é repassada ao provedor, nunca registrada.
 */
export function cerebroDosCabecalhos(h: Headers): CerebroServidor | null | "invalido" {
  const prov = h.get(H_PROV);
  const mod = h.get(H_MODELO);
  const key = h.get(H_CHAVE);
  if (prov === null && mod === null && key === null) return null;
  const p = Cerebro.safeParse({ provedor: prov, modelo: mod, chave: key });
  if (!p.success) return "invalido";
  const bc = baseEChave(p.data.provedor, p.data.chave);
  if (!bc) return "invalido";
  return { base: bc.base, model: p.data.modelo, key: bc.key, proprio: true, extra: extraRaciocinio(p.data.provedor, p.data.modelo) };
}

/** Erro do provedor, com o status HTTP, para a resposta poder explicar o que houve. */
export class ErroProvedor extends Error {
  constructor(public status: number) {
    super(`upstream ${status}`);
  }
}

/** Aviso curto, em português, para quando o modelo do usuário não respondeu. Nunca inclui a chave. */
export function avisoDoErro(e: unknown): string {
  const s = e instanceof ErroProvedor ? e.status : 0;
  if (s === 401 || s === 403) return "O provedor recusou a chave. Confira em Conexões → Conselho de IAs.";
  if (s === 404) return "O provedor não achou esse modelo. Troque o modelo em Conexões → Conselho de IAs.";
  if (s === 400) return "O provedor não aceitou o pedido (o modelo pode não existir mais). Confira o modelo em Conselho de IAs.";
  if (s === 429) return "O limite grátis do provedor acabou por agora. Tente de novo em instantes.";
  if (s >= 500) return "O provedor de IA está fora do ar no momento.";
  return "Não consegui falar com o provedor de IA.";
}
