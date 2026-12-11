import { contarPalavras, escaparHtml, maiuscula, mdParaHtml, reais } from "./texto";

/** Curso online: módulos e aulas, perguntas de revisão, página de vendas honesta, checklist de lançamento e exportação. */

export type Aula = { titulo: string; formato: "vídeo" | "leitura" | "prática"; minutos: number; objetivo: string; roteiro?: string };
export type Modulo = { titulo: string; objetivo: string; aulas: Aula[]; entrega: string; revisao: string[] };
export type Curso = { nome: string; tema: string; publico: string; resultado: string; autor: string; preco: number; garantiaDias: number; modulos: Modulo[] };

export const MOD_MAX = 10;
export const AULAS_MAX = 8;

const FASES: ((t: string, p: string, r: string) => { titulo: string; objetivo: string; entrega: string })[] = [
  (t) => ({ titulo: `Ponto de partida em ${t}`, objetivo: `Entender o cenário e definir aonde se quer chegar.`, entrega: "Escreva seu objetivo em uma frase e o que já sabe fazer hoje." }),
  (t) => ({ titulo: "Fundamentos", objetivo: `Dominar o essencial de ${t} antes de avançar.`, entrega: "Resolva o exercício guiado e compare com o gabarito." }),
  (t) => ({ titulo: "Método passo a passo", objetivo: `Aplicar o caminho completo de ${t} em um caso pequeno.`, entrega: "Faça o caso pequeno do início ao fim e registre os passos." }),
  (t) => ({ titulo: "Erros comuns e como corrigir", objetivo: `Reconhecer os tropeços mais frequentes em ${t} e se corrigir sozinho.`, entrega: "Revise o seu trabalho com a lista de erros e corrija dois pontos." }),
  (t) => ({ titulo: "Prática guiada", objetivo: `Repetir ${t} com menos ajuda, até ficar natural.`, entrega: "Entregue uma segunda versão, mais autônoma." }),
  (t) => ({ titulo: "Ferramentas e organização", objetivo: `Montar uma rotina e um conjunto de ferramentas para sustentar ${t}.`, entrega: "Monte sua rotina semanal e escolha as ferramentas." }),
  (t) => ({ titulo: "Casos reais", objetivo: `Ver ${t} aplicado em situações diferentes e extrair princípios.`, entrega: "Escolha um caso e explique o que você faria diferente." }),
  (t) => ({ titulo: "Como avançar depois do curso", objetivo: `Planejar os próximos 90 dias com ${t}.`, entrega: "Escreva seu plano de 90 dias com metas semanais." }),
];

const FINAL = (t: string, r: string) => ({ titulo: "Projeto final e plano de ação", objetivo: r ? `Juntar tudo em um projeto que mostre: ${r}.` : `Juntar tudo em um projeto final de ${t}.`, entrega: "Entregue o projeto final e o plano dos próximos passos." });

function aulasDe(titulo: string, objetivoMod: string, n: number): Aula[] {
  const modelo: Aula[] = [
    { titulo: `Visão geral: ${titulo.toLowerCase()}`, formato: "vídeo", minutos: 8, objetivo: objetivoMod },
    { titulo: "Conceitos-chave com exemplos", formato: "vídeo", minutos: 12, objetivo: "Entender os conceitos e vê-los em ação." },
    { titulo: "Demonstração passo a passo", formato: "vídeo", minutos: 15, objetivo: "Acompanhar o método sendo aplicado." },
    { titulo: "Material de apoio", formato: "leitura", minutos: 10, objetivo: "Consultar o resumo e a lista de verificação." },
    { titulo: "Sua vez: exercício", formato: "prática", minutos: 25, objetivo: "Aplicar sozinho o que foi mostrado." },
    { titulo: "Revisão e dúvidas comuns", formato: "vídeo", minutos: 7, objetivo: "Fechar o módulo e corrigir equívocos frequentes." },
    { titulo: "Aprofundamento opcional", formato: "leitura", minutos: 15, objetivo: "Ir além para quem quer mais." },
    { titulo: "Desafio extra", formato: "prática", minutos: 20, objetivo: "Testar o domínio em uma situação nova." },
  ];
  return modelo.slice(0, Math.min(AULAS_MAX, Math.max(2, n)));
}

export function estruturaCurso(e: { tema: string; publico: string; resultado: string; modulos: number; aulasPorModulo: number }): Modulo[] {
  const t = e.tema.trim() || "o tema";
  const p = e.publico.trim() || "o aluno";
  const r = e.resultado.trim();
  const n = Math.min(MOD_MAX, Math.max(2, Math.round(e.modulos)));
  const fases = [];
  for (let i = 0; i < n - 1; i++) fases.push(FASES[i % FASES.length](t, p, r));
  fases.push(FINAL(t, r));
  return fases.map((f, i) => {
    const titulo = `Módulo ${i + 1}: ${f.titulo}`;
    return {
      titulo,
      objetivo: f.objetivo,
      aulas: aulasDe(f.titulo, f.objetivo, e.aulasPorModulo),
      entrega: f.entrega,
      revisao: [
        `Explique com suas palavras a ideia central de "${f.titulo.toLowerCase()}".`,
        "Qual erro você evitaria depois desta aula, e por quê?",
        "Em que situação do seu dia você aplicaria isto esta semana?",
      ],
    };
  });
}

export const minutosTotais = (c: Pick<Curso, "modulos">) => c.modulos.reduce((s, m) => s + m.aulas.reduce((a, x) => a + x.minutos, 0), 0);
export const totalDeAulas = (c: Pick<Curso, "modulos">) => c.modulos.reduce((s, m) => s + m.aulas.length, 0);
export const horas = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h ${min % 60 ? `${min % 60} min` : ""}`.trim() : `${min} min`);

/**
 * Página de vendas em Markdown. Sem promessa de ganho ou de resultado garantido: descreve o que o aluno recebe e como a compra é protegida.
 * A garantia de 7 dias segue o direito de arrependimento do Código de Defesa do Consumidor para compras feitas pela internet.
 */
export function paginaDeVendas(c: Curso): string {
  const t = c.tema.trim() || c.nome;
  const p = c.publico.trim() || "quem quer aprender";
  const min = minutosTotais(c);
  const dias = Math.max(7, c.garantiaDias);
  return [
    `# ${c.nome}`,
    `**${c.resultado.trim() ? maiuscula(c.resultado.trim().replace(/[.!?]*$/, "")) : `Aprenda ${t} com um caminho claro, do início ao projeto final`}.**`,
    "",
    `Um curso em ${c.modulos.length} módulos, ${totalDeAulas(c)} aulas e cerca de ${horas(min)} de conteúdo, feito para ${p}.`,
    "",
    "## Para quem é",
    `- Quem quer aprender ${t} com ordem e prática, em especial ${p}.`,
    "- Quem prefere seguir um método a juntar pedaços soltos.",
    "- Quem está disposto a fazer os exercícios; é isso que traz o aprendizado.",
    "",
    "## Para quem não é",
    "- Quem procura resultado sem dedicar tempo: o curso ensina, mas quem aplica é você.",
    "- Quem já domina o conteúdo dos módulos (veja a lista abaixo antes de comprar).",
    "",
    "## O que você vai aprender",
    ...c.modulos.map((m) => `- **${m.titulo}**: ${m.objetivo}`),
    "",
    "## Como funciona",
    "- Aulas curtas, com um exercício ao final de cada módulo.",
    "- Material de apoio para consultar depois.",
    "- Você assiste no seu ritmo e no horário que quiser.",
    "",
    "## Quem ensina",
    c.autor.trim() ? `${c.autor.trim()}. Conte aqui, em 3 linhas verdadeiras, sua experiência real com ${t}.` : `Apresente-se em 3 linhas verdadeiras: sua experiência real com ${t}.`,
    "",
    "## Investimento",
    c.preco > 0 ? `${reais(c.preco)}. Confira se há opção de parcelamento na página de pagamento.` : "Informe o valor e as formas de pagamento.",
    "",
    "## Garantia",
    `Se você não gostar, pode pedir o reembolso em até ${dias} dias após a compra, sem perguntas. É o seu direito de arrependimento, previsto no Código de Defesa do Consumidor.`,
    "",
    "## Perguntas frequentes",
    "**Preciso ter experiência?**  \nVeja o que o Módulo 1 pressupõe e diga com sinceridade se é preciso algo antes.",
    "",
    "**Por quanto tempo tenho acesso?**  \nInforme o prazo real de acesso.",
    "",
    "**Como tiro dúvidas?**  \nInforme o canal e o prazo de resposta que você consegue cumprir.",
    "",
    "> Os resultados variam conforme a dedicação de cada aluno. Este curso não promete ganhos nem resultados específicos.",
  ].join("\n");
}

export type ItemLancamento = { quando: string; dias: number; tarefa: string };

export function checklistLancamento(): ItemLancamento[] {
  const L = (dias: number, tarefa: string): ItemLancamento => ({ dias, quando: dias === 0 ? "Dia do lançamento" : dias < 0 ? `${-dias} dias antes` : `${dias} dias depois`, tarefa });
  return [
    L(-30, "Valide o interesse: pergunte a 10 pessoas do público se pagariam e por quê."),
    L(-21, "Grave os módulos 1 e 2 e mostre a 3 pessoas para ouvir onde travam."),
    L(-14, "Escolha a plataforma de hospedagem e de pagamento e faça uma compra de teste."),
    L(-10, "Publique a página de vendas; leia em voz alta e corte tudo o que você não cumpriria."),
    L(-7, "Comece a avisar a lista: conteúdo útil sobre o tema, sem vender ainda."),
    L(-3, "Abra a lista de espera e responda cada dúvida que chegar."),
    L(-1, "Reveja os links, o e-mail de boas-vindas, o suporte e a política de reembolso."),
    L(0, "Abra as vendas; avise lista e redes; fique disponível para dúvidas."),
    L(3, "Peça o primeiro retorno dos alunos e corrija o que atrapalha."),
    L(7, "Feche a primeira rodada; só use escassez real (prazo ou vagas que existam de fato)."),
    L(14, "Reúna depoimentos com autorização por escrito e atualize a página."),
  ];
}

export function cursoParaMarkdown(c: Curso): string {
  const corpo = c.modulos.map((m) => [`## ${m.titulo}`, `**Objetivo:** ${m.objetivo}`, "", ...m.aulas.map((a, i) => `${i + 1}. ${a.titulo} (${a.formato}, ${a.minutos} min): ${a.objetivo}`), "", `**Entrega do módulo:** ${m.entrega}`, "", "**Perguntas de revisão:**", ...m.revisao.map((r) => `- ${r}`)].join("\n"));
  return [`# ${c.nome}`, `${c.modulos.length} módulos, ${totalDeAulas(c)} aulas, ${horas(minutosTotais(c))}.`, "", ...corpo].join("\n\n");
}

/** Um documento HTML completo, com estilo simples, a partir de Markdown. */
export function documentoHtml(titulo: string, md: string): string {
  const css = "body{font-family:Georgia,serif;line-height:1.6;max-width:44rem;margin:2rem auto;padding:0 1rem;color:#1a1a1a}h1,h2{font-family:Helvetica,Arial,sans-serif}blockquote{border-left:3px solid #b8924a;margin:1rem 0;padding:.1rem 1rem;color:#555;background:#faf6ec}";
  return `<!doctype html>\n<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escaparHtml(titulo)}</title><style>${css}</style></head><body>\n${mdParaHtml(md)}\n</body></html>`;
}

export const cursoParaHtml = (c: Curso, vendas: boolean) => documentoHtml(c.nome, vendas ? paginaDeVendas(c) : cursoParaMarkdown(c));

export const palavrasDoCurso = (c: Curso) => contarPalavras(cursoParaMarkdown(c));
