import { embaralhar, hash, maiuscula } from "./texto";

/**
 * Ideias criativas sem depender de IA: ganchos, pautas de conteúdo, produtos digitais e nomes.
 * A mesma entrada com a mesma "rodada" dá sempre o mesmo resultado; mudar a rodada traz outras combinações.
 */

export type Entrada = { tema: string; publico: string; rodada: number };

const sem = (e: Entrada) => hash(`${e.tema.toLowerCase()}|${e.publico.toLowerCase()}`) + e.rodada * 7919;
const quem = (e: Entrada) => e.publico.trim() || "quem está começando";

const GANCHOS: ((t: string, p: string) => string)[] = [
  (t) => `O erro mais comum em ${t} (e como evitar em 5 minutos)`,
  (t, p) => `Para ${p}: pare de fazer isso com ${t}`,
  (t) => `3 coisas que eu gostaria de saber antes de começar em ${t}`,
  (t) => `${maiuscula(t)}: o que quase ninguém te conta`,
  (t, p) => `Começando em ${t}? O caminho simples para ${p}`,
  (t) => `Um passo simples de ${t} que cabe na sua semana`,
  (t) => `Por que ${t} parece difícil (e o que realmente ajuda)`,
  (t) => `Antes de gastar dinheiro com ${t}, veja isto`,
  (t) => `O que fazer nos primeiros 7 dias de ${t}`,
  (t) => `${maiuscula(t)} em 60 segundos: o essencial`,
  (t, p) => `Mito ou verdade? O que dizem para ${p} sobre ${t}`,
  (t) => `O básico de ${t} que resolve 80% do começo`,
  (t) => `Checklist de ${t}: salve para não esquecer`,
  (t) => `Eu testei um método de ${t} por 7 dias; veja o que aprendi`,
  (t, p) => `A dúvida mais comum entre ${p} sobre ${t}, respondida`,
  (t) => `Pare de procrastinar ${t}: faça só isto hoje`,
];

export function ganchos(e: Entrada, n = 8): string[] {
  return embaralhar(GANCHOS, sem(e)).slice(0, n).map((f) => f(e.tema, quem(e)));
}

export type IdeiaConteudo = { formato: string; titulo: string; plataforma: string };

const FORMATOS: { formato: string; plataforma: string; modelos: ((t: string, p: string) => string)[] }[] = [
  { formato: "Mito vs. verdade", plataforma: "Reels / TikTok", modelos: [(t) => `Mito: "${t} é só para quem tem talento". O que realmente pesa`, (t) => `3 mitos sobre ${t} que atrasam você`] },
  { formato: "Passo a passo", plataforma: "YouTube / carrossel", modelos: [(t) => `${maiuscula(t)} em 5 passos, do zero ao primeiro resultado`, (t) => `O passo a passo para começar ${t} esta semana`] },
  { formato: "Erro comum", plataforma: "Reels / Shorts", modelos: [(t) => `O erro nº 1 em ${t}`, (t, p) => `Erros comuns de ${p} em ${t} e como corrigir`] },
  { formato: "Checklist", plataforma: "Carrossel", modelos: [(t) => `Checklist de ${t} para salvar`, (t) => `Antes de começar ${t}: confira estes 7 itens`] },
  { formato: "Comparação", plataforma: "Carrossel / YouTube", modelos: [(t) => `Dois caminhos em ${t}: qual combina com você?`, (t) => `Iniciante x experiente em ${t}: o que muda`] },
  { formato: "História", plataforma: "Reels / Stories", modelos: [(t) => `Como eu errei em ${t} e o que mudei`, (t) => `O dia em que ${t} finalmente fez sentido`] },
  { formato: "Bastidores", plataforma: "Stories", modelos: [(t) => `Bastidores: como organizo meu trabalho com ${t}`, (t) => `Meu dia fazendo ${t}, sem edição`] },
  { formato: "Pergunta do público", plataforma: "Stories / Reels", modelos: [(t) => `Responda: qual sua maior dúvida sobre ${t}?`, (t, p) => `A dúvida mais comum entre ${p} sobre ${t}`] },
  { formato: "Ferramenta ou recurso", plataforma: "YouTube / Shorts", modelos: [(t) => `Ferramentas gratuitas para ${t} que valem seu tempo`, (t) => `O que eu uso para ${t} (e o que dispensei)`] },
  { formato: "Desafio", plataforma: "Reels / grupo", modelos: [(t) => `Desafio de 7 dias de ${t}: dia 1`, (t) => `Faça isto por 7 dias e me conte como foi (${t})`] },
  { formato: "Resumo de estudo ou livro", plataforma: "Carrossel / blog", modelos: [(t) => `O que a ciência já mostrou sobre ${t}, em linguagem simples`, (t) => `3 lições de um livro sobre ${t}`] },
  { formato: "Antes e depois do processo", plataforma: "Reels", modelos: [(t) => `Meu primeiro ${t} x o atual: o que mudou no processo`, (t) => `Como refinei meu método de ${t}`] },
];

export function ideiasConteudo(e: Entrada, n = 30): IdeiaConteudo[] {
  const r = embaralhar(FORMATOS, sem(e) + 1);
  const out: IdeiaConteudo[] = [];
  // todos os formatos entram antes de qualquer um repetir
  for (let volta = 0; out.length < n && volta < 2; volta++) {
    for (const f of r) {
      if (out.length >= n) break;
      out.push({ formato: f.formato, plataforma: f.plataforma, titulo: f.modelos[(volta + hash(f.formato + e.tema)) % f.modelos.length](e.tema, quem(e)) });
    }
  }
  // completa com ganchos para chegar ao número pedido
  for (const g of ganchos({ ...e, rodada: e.rodada + 1 }, 16)) {
    if (out.length >= n) break;
    if (!out.some((o) => o.titulo === g)) out.push({ formato: "Gancho direto", plataforma: "Qualquer rede", titulo: g });
  }
  return out.slice(0, n);
}

export type IdeiaProduto = { tipo: string; titulo: string; descricao: string; faixa: string; esforco: "baixo" | "médio" | "alto" };

/** Produtos digitais do mais simples ao mais completo. As faixas de preço são ponto de partida para testar, não promessa. */
export function ideiasProduto(e: Entrada): IdeiaProduto[] {
  const t = e.tema;
  const p = quem(e);
  return [
    { tipo: "Checklist ou planilha", titulo: `Kit de partida em ${t}`, descricao: `Um arquivo pronto para usar no mesmo dia, feito para ${p}. Bom para validar o interesse.`, faixa: "R$ 9 a R$ 27", esforco: "baixo" },
    { tipo: "E-book", titulo: `Guia prático de ${t} para ${p}`, descricao: "Um problema, um método, exercícios no fim de cada capítulo. 30 a 60 páginas.", faixa: "R$ 19 a R$ 47", esforco: "médio" },
    { tipo: "Mini-curso", titulo: `${maiuscula(t)} em 7 dias`, descricao: "Aulas curtas em vídeo com uma tarefa por dia. Fácil de terminar, por isso gera boas avaliações.", faixa: "R$ 47 a R$ 97", esforco: "médio" },
    { tipo: "Curso completo", titulo: `Método de ${t}: do básico ao avançado`, descricao: "Módulos, projeto final e material de apoio. Só vale depois de provar a demanda com um produto menor.", faixa: "R$ 197 a R$ 497", esforco: "alto" },
    { tipo: "Mentoria em grupo", titulo: `Acompanhamento de ${t} por 8 semanas`, descricao: "Encontros ao vivo e revisão do trabalho de cada pessoa. Poucas vagas, porque o seu tempo é limitado de verdade.", faixa: "R$ 497 a R$ 1.500", esforco: "alto" },
    { tipo: "Comunidade", titulo: `Clube de ${t}`, descricao: "Assinatura com troca entre membros e conteúdo mensal. Receita recorrente, exige constância.", faixa: "R$ 19 a R$ 49 por mês", esforco: "médio" },
  ];
}

const PREFIXOS = ["Método", "Jornada", "Código", "Rota", "Plano", "Base", "Prumo", "Mapa", "Clube", "Ateliê", "Norte", "Ofício"];
const SUFIXOS = ["na prática", "essencial", "sem atalhos", "passo a passo", "do zero", "em foco", "de verdade", "simples"];

/** Nomes para produto ou marca a partir do tema. Confira disponibilidade (domínio, @ e registro) antes de adotar. */
export function nomes(e: Entrada, n = 8): string[] {
  const palavra = (e.tema.trim().split(/\s+/).find((w) => w.length > 3) ?? e.tema.trim()) || "Maximus";
  const base = maiuscula(palavra);
  const pre = embaralhar(PREFIXOS, sem(e) + 2);
  const suf = embaralhar(SUFIXOS, sem(e) + 3);
  const out: string[] = [];
  for (let i = 0; out.length < n; i++) {
    out.push(i % 2 === 0 ? `${pre[(i / 2) % pre.length]} ${base}` : `${base} ${suf[((i - 1) / 2) % suf.length]}`);
    if (i > 40) break;
  }
  return [...new Set(out)].slice(0, n);
}
