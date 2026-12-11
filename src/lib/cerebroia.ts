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

type Sugestao = { id: string; rotulo: string };
export const PROVEDORES = {
  openrouter: {
    nome: "OpenRouter (Nemotron grátis)",
    base: "https://openrouter.ai/api/v1",
    modelo: "nvidia/nemotron-3-super-120b-a12b:free",
    sugestoes: [
      { id: "nvidia/nemotron-3-super-120b-a12b:free", rotulo: "Nemotron 3 Super, 120B (12B ativos), raciocina" },
      { id: "nvidia/nemotron-3-ultra-550b-a55b:free", rotulo: "Nemotron 3 Ultra, 550B (55B ativos), o mais forte" },
      { id: "nvidia/nemotron-3.5-lightning:free", rotulo: "Nemotron 3.5 Lightning, 30B (3B ativos), rápido" },
      { id: "nvidia/nemotron-3-nano-30b-a3b:free", rotulo: "Nemotron 3 Nano, 30B (3B ativos)" },
      { id: "openrouter/free", rotulo: "Qualquer modelo grátis disponível" },
    ] as Sugestao[],
    onde: "https://openrouter.ai/keys",
  },
  nvidia: {
    nome: "NVIDIA (Nemotron direto)",
    base: "https://integrate.api.nvidia.com/v1",
    modelo: "nvidia/nemotron-3-super-120b-a12b",
    sugestoes: [
      { id: "nvidia/nemotron-3-super-120b-a12b", rotulo: "Nemotron 3 Super, 120B (12B ativos)" },
      { id: "nvidia/nemotron-3-ultra-550b-a55b", rotulo: "Nemotron 3 Ultra, 550B (55B ativos)" },
      { id: "nvidia/nemotron-3-nano-30b-a3b", rotulo: "Nemotron 3 Nano, 30B (3B ativos)" },
    ] as Sugestao[],
    onde: "https://build.nvidia.com/settings/api-keys",
  },
  groq: {
    nome: "Groq (muito rápido)",
    base: "https://api.groq.com/openai/v1",
    modelo: "openai/gpt-oss-120b",
    sugestoes: [
      { id: "openai/gpt-oss-120b", rotulo: "GPT-OSS 120B, raciocina" },
      { id: "openai/gpt-oss-20b", rotulo: "GPT-OSS 20B, rápido" },
      { id: "llama-3.3-70b-versatile", rotulo: "Llama 3.3 70B" },
    ] as Sugestao[],
    onde: "https://console.groq.com/keys",
  },
  gemini: {
    nome: "Google Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    modelo: "gemini-flash-latest",
    sugestoes: [
      { id: "gemini-flash-latest", rotulo: "Gemini Flash (o mais novo)" },
      { id: "gemini-2.5-flash", rotulo: "Gemini 2.5 Flash" },
      { id: "gemini-2.5-flash-lite", rotulo: "Gemini 2.5 Flash-Lite, leve" },
    ] as Sugestao[],
    onde: "https://aistudio.google.com/apikey",
  },
} as const;
export type ProvedorId = keyof typeof PROVEDORES;
export const ehProvedor = (x: unknown): x is ProvedorId => typeof x === "string" && Object.hasOwn(PROVEDORES, x);

const modelo = z.string().regex(/^[A-Za-z0-9._:/-]{1,80}$/);
const chave = z.string().regex(/^[\x21-\x7e]{8,200}$/); // ASCII visível, sem espaço
export const Cerebro = z.object({ provedor: z.enum(["openrouter", "nvidia", "groq", "gemini"]), modelo, chave }).strict();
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
export type CerebroServidor = { base: string; model: string; key: string; proprio: boolean };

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
  return { base: PROVEDORES[p.data.provedor].base, model: p.data.modelo, key: p.data.chave, proprio: true };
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
  if (s === 401 || s === 403) return "O provedor recusou a chave do Cérebro de IA. Confira em Conexões.";
  if (s === 404) return "O provedor não achou esse modelo. Troque o nome do modelo em Conexões.";
  if (s === 400) return "O provedor não aceitou o pedido (o modelo pode não existir mais). Confira o modelo em Conexões.";
  if (s === 429) return "O limite grátis do provedor acabou por agora. Tente de novo em instantes.";
  if (s >= 500) return "O provedor de IA está fora do ar no momento.";
  return "Não consegui falar com o provedor de IA.";
}
