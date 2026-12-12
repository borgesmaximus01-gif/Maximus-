import { relatedTo, searchLibrary, type Item } from "./library";
import type { ChatMsg } from "./store";
import type { ModeId } from "./security";

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

export const RESEARCH_PREFIX = "Pesquisa estruturada:";
export const isResearch = (t: string) => t.trimStart().toLowerCase().startsWith(RESEARCH_PREFIX.toLowerCase());
export const researchPrompt = (q: string) => `${RESEARCH_PREFIX} ${q.trim().slice(0, 600)}`;
export const researchTopic = (t: string) => t.trimStart().slice(RESEARCH_PREFIX.length).trim();

/** Instruções extras para o modelo quando o usuário pede um dossiê. */
export const RESEARCH_ADDENDUM = [
  "O usuário pediu uma PESQUISA ESTRUTURADA. Você não tem acesso à internet nesta conversa: deixe isso claro em uma frase e não finja ter consultado fontes novas.",
  "Entregue, nesta ordem e de forma enxuta: (1) a pergunta reformulada e 2 a 4 subperguntas; (2) o que o conhecimento estabelecido sugere, com o NÍVEL DE CONFIANÇA (alto, médio ou baixo) e por quê; (3) onde há divergência ou incerteza; (4) o que checar em uma fonte primária (tipo de estudo, amostra, tamanho do efeito); (5) aplicação prática em 1 ou 2 passos.",
  "Cite apenas obras, autores e anos de que você tem certeza. Se não tiver certeza de uma referência, diga o tipo de fonte a procurar em vez de inventar título, número ou link.",
].join("\n");

export type Hit =
  | { tipo: "biblioteca"; id: string; titulo: string; trecho: string }
  | { tipo: "conversa"; modo: ModeId; titulo: string; trecho: string }
  | { tipo: "meta"; id: string; titulo: string; trecho: string };

const around = (text: string, term: string) => {
  const i = norm(text).indexOf(term);
  const start = Math.max(0, i - 40);
  const s = text.slice(start, start + 140).replace(/\s+/g, " ").trim();
  return `${start > 0 ? "…" : ""}${s}${start + 140 < text.length ? "…" : ""}`;
};

/** Busca local em tudo o que o MAXIMUS sabe: biblioteca, conversas salvas e metas. Nada sai do navegador. */
export function searchAll(
  q: string,
  data: { chats: Partial<Record<ModeId, ChatMsg[]>>; goals: { id: string; texto: string; area: string }[]; nomes: Record<ModeId, string> },
  limit = 24,
): Hit[] {
  const termos = norm(q).split(/\s+/).filter(Boolean).slice(0, 6);
  if (!termos.length) return [];
  const hits: Hit[] = [];

  for (const i of searchLibrary({ q }).slice(0, 8)) {
    hits.push({ tipo: "biblioteca", id: i.id, titulo: i.titulo, trecho: `${i.autor}, ${i.ano} · ${i.resumo.slice(0, 110)}…` });
  }
  for (const g of data.goals) {
    const h = norm(g.texto);
    if (termos.every((t) => h.includes(t))) hits.push({ tipo: "meta", id: g.id, titulo: `Meta (${g.area})`, trecho: g.texto });
  }
  for (const [modo, msgs] of Object.entries(data.chats) as [ModeId, ChatMsg[] | undefined][]) {
    for (const m of msgs ?? []) {
      if (m.intro) continue;
      const h = norm(m.content);
      if (termos.every((t) => h.includes(t))) {
        hits.push({ tipo: "conversa", modo, titulo: `${data.nomes[modo]} · ${m.role === "user" ? "você" : "MAXIMUS"}`, trecho: around(m.content, termos[0]) });
      }
    }
  }
  return hits.slice(0, limit);
}

/** Resposta do núcleo local para um dossiê: estrutura a pesquisa e aponta o acervo. Não inventa fontes. */
export function dossieLocal(pedido: string): string {
  const q = researchTopic(pedido) || "o tema";
  const achados: Item[] = relatedTo(q, 3);
  const acervo = achados.length
    ? achados.map((i) => `- **${i.titulo}** (${i.autor}, ${i.ano})`).join("\n")
    : "- Nada específico no acervo sobre isso. Vale começar pelos níveis de evidência (aba Biblioteca).";
  return [
    `**Dossiê local: ${q.slice(0, 140)}**`,
    "Sem a IA conectada e sem internet aqui, eu não vou citar estudos novos nem inventar números. O que faço é estruturar a sua pesquisa.",
    "**1. Quebre a pergunta**\n- O que exatamente você quer saber (definição do termo)?\n- Para quem vale: idade, nível, contexto?\n- Qual efeito esperar e em quanto tempo?",
    "**2. Que evidência procurar**\n- Primeiro revisões sistemáticas e meta-análises; depois ensaios randomizados; depois estudos observacionais.\n- Relato pessoal e opinião de especialista servem para gerar hipóteses, não para concluir.",
    `**3. No acervo do MAXIMUS**\n${acervo}`,
    "**4. Teste de realidade**\n- Qual o tamanho do efeito, e não só se ele existe?\n- Quantas pessoas, por quanto tempo, e foi replicado?\n- Quem financiou e quem ganha se você acreditar?",
    "**Próximo passo:** escreva a pergunta em uma frase, procure uma revisão sistemática sobre ela e volte aqui com o que encontrou que eu ajudo a interpretar.",
  ].join("\n\n");
}
