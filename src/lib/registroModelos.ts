import type { Membro } from "./conselho";
import { MODELOS_1T } from "./trio1t";

/**
 * Registro tipado dos modelos que o Maximus sabe chamar (Estatuto §5, B-04). Cada campo vem de uma fonte nomeada;
 * o que não foi confirmado é `null`, nunca um número chutado. Tamanho não mede qualidade: `medido` fica `null` até
 * existir uma avaliação real gravada (botão "Testar os modelos" / `npm run avaliar`).
 */
export type Papel = "juiz" | "voz-pesada" | "voz" | "auxiliar-leve";
export type ModeloRegistrado = {
  id: string;
  familia: string;
  nome: string;
  /** bilhões de parâmetros no total e ativos (MoE); null = não confirmado */
  totalB: number | null;
  ativosB: number | null;
  licenca: string;
  papel: Papel;
  /** onde chamar, em ordem de preferência (id exato por provedor) */
  acessos: Membro[];
  /** de onde vêm os dados desta linha */
  fonte: string;
  /** resultado de avaliação real; null = nunca medido */
  medido: null | { acerto: number; amostra: number; em: string };
};

const um1T = (familia: string) => MODELOS_1T.find((m) => m.familia === familia)!;

export const REGISTRO: ModeloRegistrado[] = [
  { id: "nemotron-3-ultra", familia: "nemotron", nome: "NVIDIA Nemotron 3 Ultra 550B", totalB: 550, ativosB: 55, licenca: "NVIDIA Open Model License (conferir no cartão do modelo)", papel: "juiz",
    acessos: [{ p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" }, { p: "nvidia", m: "nvidia/nemotron-3-ultra-550b-a55b" }], fonte: "cartão do modelo na Hugging Face (nome A55B) e catálogos dos provedores", medido: null },
  { id: "kimi-k2", familia: "kimi", nome: um1T("kimi").nome, totalB: 1000, ativosB: 32, licenca: um1T("kimi").licenca, papel: "voz-pesada", acessos: um1T("kimi").acessos, fonte: "src/lib/trio1t.ts (pesquisa de 12/12/2026)", medido: null },
  { id: "ling-2-6-1t", familia: "ling", nome: um1T("ling").nome, totalB: 1000, ativosB: null, licenca: um1T("ling").licenca, papel: "voz-pesada", acessos: um1T("ling").acessos, fonte: "src/lib/trio1t.ts", medido: null },
  { id: "deepseek-v4-pro", familia: "deepseek", nome: um1T("deepseek").nome, totalB: null, ativosB: null, licenca: um1T("deepseek").licenca, papel: "voz-pesada", acessos: um1T("deepseek").acessos, fonte: "src/lib/trio1t.ts (fontes divergem entre 1T e 1,6T, por isso o total fica nulo)", medido: null },
  { id: "kimi-k3", familia: "kimi", nome: "Kimi K3", totalB: 2800, ativosB: null, licenca: "conferir", papel: "voz-pesada", acessos: [{ p: "nvidia", m: "moonshotai/kimi-k3" }], fonte: "docs/estatuto/MODEL_REGISTRY.md (pago/fora do ciclo; NVIDIA avisa que pode sair do ar)", medido: null },
  { id: "gpt-oss-120b", familia: "gpt-oss", nome: "GPT-OSS 120B", totalB: 120, ativosB: null, licenca: "Apache 2.0", papel: "juiz",
    acessos: [{ p: "groq", m: "openai/gpt-oss-120b" }, { p: "nvidia", m: "openai/gpt-oss-120b" }, { p: "openrouter", m: "openai/gpt-oss-120b:free" }, { p: "cloudflare", m: "@cf/openai/gpt-oss-120b" }], fonte: "repositório openai/gpt-oss e catálogos dos provedores", medido: null },
  { id: "gpt-oss-20b", familia: "gpt-oss", nome: "GPT-OSS 20B", totalB: 20, ativosB: null, licenca: "Apache 2.0", papel: "auxiliar-leve",
    acessos: [{ p: "groq", m: "openai/gpt-oss-20b" }, { p: "kaggle", m: "gpt-oss-20b" }], fonte: "repositório openai/gpt-oss", medido: null },
  { id: "nemotron-3-super", familia: "nemotron", nome: "NVIDIA Nemotron 3 Super 120B", totalB: 120, ativosB: 12, licenca: "NVIDIA Open Model License (conferir)", papel: "voz",
    acessos: [{ p: "openrouter", m: "nvidia/nemotron-3-super-120b-a12b:free" }, { p: "nvidia", m: "nvidia/nemotron-3-super-120b-a12b" }], fonte: "nome A12B nos catálogos", medido: null },
];

/** Modelo de ~145B que o dono citou: nenhum catalogado tem esse tamanho. Fica registrado como pendência, não como modelo. */
export const NAO_IDENTIFICADOS = [{ descricao: "modelo de aproximadamente 145B citado pelo dono", situacao: "não identificado; aguardando o nome exato" }] as const;

/** Chaves de ambiente que dão acesso a cada provedor (só o nome da variável, nunca o valor). */
export const VAR_DO_PROVEDOR: Partial<Record<Membro["p"], string>> = { openrouter: "OPENROUTER_API_KEY", nvidia: "NVIDIA_API_KEY", groq: "GROQ_API_KEY", gemini: "GEMINI_API_KEY" };

export type Disponibilidade = { id: string; nome: string; chamavel: boolean; por: Membro | null; falta: string[] };

/** Quais modelos do registro este servidor consegue chamar AGORA, olhando só se a chave existe (não gasta chamada). */
export function disponibilidade(env: Record<string, string | undefined> = process.env): Disponibilidade[] {
  const tem = (p: Membro["p"]) => { const v = VAR_DO_PROVEDOR[p]; return !!v && (env[v]?.trim().length ?? 0) >= 8; };
  return REGISTRO.map((r) => {
    const por = r.acessos.find((a) => tem(a.p)) ?? null;
    return { id: r.id, nome: r.nome, chamavel: !!por, por, falta: por ? [] : [...new Set(r.acessos.map((a) => VAR_DO_PROVEDOR[a.p]).filter((x): x is string => !!x))] };
  });
}
