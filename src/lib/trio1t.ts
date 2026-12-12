import { MAX_MEMBROS, PREFERIDOS, montarCompleto, type Chaves, type Membro } from "./conselho";
import { familia } from "./modelos";

/**
 * Os modelos abertos de cerca de 1 trilhão de parâmetros (ou mais) que o Maximus sabe chamar, e como juntar TRÊS deles de
 * famílias diferentes no conselho. Pesquisa de 12/12/2026 em fontes secundárias (ver docs/modelos-1t.md): tamanhos e licenças
 * vêm das páginas dos próprios modelos; a disponibilidade GRÁTIS muda toda semana e só é confirmada por uma chamada real
 * (botão "Testar os modelos" ou `npm run avaliar`). Nada aqui afirma qualidade: quem mede é a avaliação.
 * Treinar ou ajustar pesos de 1T não é possível sem custo; o que se faz é CHAMAR esses modelos e combinar as respostas.
 */
export type Modelo1T = { familia: string; nome: string; params: string; licenca: string; /** onde chamar, em ordem de preferência */ acessos: Membro[] };

export const MODELOS_1T: Modelo1T[] = [
  {
    familia: "kimi",
    nome: "Kimi K2 (Moonshot)",
    params: "1T no total, 32B ativos (MoE)",
    licenca: "MIT modificada (exige atribuição só em uso muito grande)",
    acessos: [
      { p: "openrouter", m: "moonshotai/kimi-k2:free" },
      { p: "nvidia", m: "moonshotai/kimi-k2-instruct" },
      { p: "cloudflare", m: "@cf/moonshotai/kimi-k2.5" },
    ],
  },
  {
    familia: "ling",
    nome: "Ling 2.6 1T (Ant Group / inclusionAI)",
    params: "1T no total (MoE)",
    licenca: "MIT (Ling-1T)",
    acessos: [{ p: "openrouter", m: "inclusionai/ling-2.6-1t:free" }],
  },
  {
    familia: "deepseek",
    nome: "DeepSeek V4 Pro",
    params: "cerca de 1,6T no total (fontes divergem: 1T a 1,6T)",
    licenca: "MIT segundo a fonte mais recente (conferir no repositório do modelo)",
    acessos: [{ p: "nvidia", m: "deepseek-ai/deepseek-v4-pro-0813" }],
  },
];

export type TrioMontado = {
  /** vozes do conselho: o trio de 1T primeiro, depois as demais (máx. MAX_MEMBROS) */
  membros: Membro[];
  /** quais famílias de 1T entraram */
  trio: string[];
  /** famílias de 1T que NÃO entraram e que provedor (chave) falta para cada uma */
  faltam: { familia: string; nome: string; precisa: string[] }[];
  /** juiz: de família diferente de todas as vozes que ele julga, quando houver chave para isso */
  juiz?: Membro;
  /** o juiz precisou ser da mesma família de uma voz (sem chave para um independente) */
  juizNaoIndependente: boolean;
};

/** Juízes em ordem de preferência: GPT-OSS 120B, depois Nemotron Ultra, depois Gemini (nenhum é família do trio). */
const JUIZES: Membro[] = [
  { p: "groq", m: "openai/gpt-oss-120b" },
  { p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-ultra-550b-a55b" },
  { p: "gemini", m: "gemini-flash-latest" },
  { p: "cloudflare", m: "@cf/openai/gpt-oss-120b" },
];

/**
 * Monta o conselho com até 3 modelos de ~1T de famílias diferentes + "o resto" (os demais preferidos, sem repetir família)
 * e escolhe um juiz de família distinta das vozes: o autor não julga o próprio texto.
 * Só usa o que tem chave; o que falta vem explicado em `faltam`, sem simular nada.
 */
export function montarTrio1T(chaves: Chaves): TrioMontado {
  const membros: Membro[] = [];
  const trio: string[] = [];
  const faltam: TrioMontado["faltam"] = [];
  for (const m of MODELOS_1T) {
    const acesso = m.acessos.find((a) => chaves[a.p]);
    if (acesso) {
      membros.push(acesso);
      trio.push(m.familia);
    } else faltam.push({ familia: m.familia, nome: m.nome, precisa: [...new Set(m.acessos.map((a) => a.p))] });
  }
  const familias = new Set(membros.map((x) => familia(x.m)));
  // o juiz é escolhido ANTES do resto: a família dele fica reservada, para ele não julgar um texto da própria família
  const independente = JUIZES.find((j) => chaves[j.p] && !familias.has(familia(j.m)));
  const juiz = independente ?? JUIZES.find((j) => chaves[j.p]) ?? membros[0];
  if (independente) familias.add(familia(independente.m));
  // "o resto": segue a ordem de preferência do conselho, uma voz por família; sobra um lugar para o juiz
  for (const c of [...montarCompleto(chaves), ...PREFERIDOS.filter((x) => chaves[x.p])]) {
    if (membros.length >= MAX_MEMBROS - 1) break;
    if (familias.has(familia(c.m))) continue;
    familias.add(familia(c.m));
    membros.push(c);
  }
  if (juiz && !membros.some((x) => x.p === juiz.p && x.m === juiz.m) && membros.length < MAX_MEMBROS) membros.push(juiz);
  return { membros, trio, faltam, juiz, juizNaoIndependente: !!juiz && !independente };
}
