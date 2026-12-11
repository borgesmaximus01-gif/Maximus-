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

export const PROVEDORES = {
  groq: {
    nome: "Groq",
    base: "https://api.groq.com/openai/v1",
    modelo: "openai/gpt-oss-20b",
    sugestoes: ["openai/gpt-oss-20b", "openai/gpt-oss-120b", "llama-3.3-70b-versatile"],
    onde: "https://console.groq.com/keys",
  },
  gemini: {
    nome: "Google Gemini",
    base: "https://generativelanguage.googleapis.com/v1beta/openai",
    modelo: "gemini-flash-latest",
    sugestoes: ["gemini-flash-latest", "gemini-2.5-flash", "gemini-2.5-flash-lite"],
    onde: "https://aistudio.google.com/apikey",
  },
  openrouter: {
    nome: "OpenRouter",
    base: "https://openrouter.ai/api/v1",
    modelo: "openrouter/free",
    sugestoes: ["openrouter/free", "meta-llama/llama-3.3-70b-instruct:free"],
    onde: "https://openrouter.ai/keys",
  },
} as const;
export type ProvedorId = keyof typeof PROVEDORES;
export const ehProvedor = (x: unknown): x is ProvedorId => typeof x === "string" && Object.hasOwn(PROVEDORES, x);

const modelo = z.string().regex(/^[A-Za-z0-9._:/-]{1,80}$/);
const chave = z.string().regex(/^[\x21-\x7e]{8,200}$/); // ASCII visível, sem espaço
export const Cerebro = z.object({ provedor: z.enum(["groq", "gemini", "openrouter"]), modelo, chave }).strict();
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
