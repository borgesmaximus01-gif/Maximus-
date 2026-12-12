import { embaralhar, hash, maiuscula } from "./texto";

/** Marketing: calendário de 30 dias, textos persuasivos (AIDA, PAS, BAB), sequência de e-mails e checagem de honestidade. */

export type Oferta = { produto: string; publico: string; dor: string; beneficio: string; oferta: string; cta: string; marca: string };

const lim = (s: string, d: string) => s.trim() || d;
const ponto = (s: string) => s.trim().replace(/[.!?]*$/, "");

/* ------------------------------------------------------------------ calendário */
export type Pilar = "educar" | "conectar" | "provar" | "vender";
export type DiaPlano = { dia: number; semana: number; pilar: Pilar; formato: string; tema: string; chamada: string };

const FORMATOS = ["Reels / vídeo curto", "Carrossel", "Stories", "Post de texto", "Vídeo no YouTube", "Enquete nos Stories", "Live curta"];

const TEMAS: Record<Pilar, ((p: string, pub: string, d: string) => string)[]> = {
  educar: [
    (p) => `Um erro comum de quem começa com ${p}`,
    (p) => `Passo a passo: o primeiro resultado com ${p}`,
    (_, pub) => `3 dicas rápidas para ${pub}`,
    (p) => `Mito sobre ${p} que atrapalha`,
    (p) => `Checklist para salvar: ${p}`,
    (p) => `Como escolher bem em ${p}`,
  ],
  conectar: [
    (p) => `Por que comecei a trabalhar com ${p}`,
    (_, pub) => `Pergunta para ${pub}: qual é a sua maior dificuldade hoje?`,
    () => `Bastidores do meu dia de trabalho`,
    (p) => `Uma lição que ${p} me ensinou`,
    () => `Um erro meu e o que aprendi`,
  ],
  provar: [
    (p) => `Uma história real de quem usou ${p} (com autorização)`,
    (p) => `Processo: como o ${p} é feito, de ponta a ponta`,
    (p) => `Perguntas que recebi sobre ${p}, respondidas`,
    () => `Resultado de um teste que fiz, com os números reais e as limitações`,
  ],
  vender: [
    (p) => `Apresentação do ${p}: para quem é e para quem não é`,
    (_, __, d) => `A dor que o produto resolve: ${d || "o problema do seu cliente"}`,
    (p) => `Dúvidas antes de comprar ${p}`,
    () => `O que está incluído, mostrado na tela`,
    () => `Prazo e condições da oferta (só os reais)`,
  ],
};

const CHAMADAS: Record<Pilar, string> = {
  educar: "Salve para consultar depois.",
  conectar: "Conta nos comentários: e você?",
  provar: "Quer ver mais bastidores? Comente 'quero'.",
  vender: "O link está na bio. Dúvidas? Chame no direct.",
};

/** Quatro semanas: aprender, conectar, provar e, só depois, vender com mais força. A venda aparece nas semanas anteriores, mas em dose menor. */
export function calendario30(o: Pick<Oferta, "produto" | "publico" | "dor">, rodada = 0): DiaPlano[] {
  const prod = lim(o.produto, "seu produto");
  const pub = lim(o.publico, "seu público");
  const semente = hash(`${prod}|${pub}`) + rodada * 101;
  const peso: Pilar[][] = [
    ["educar", "educar", "conectar", "educar", "conectar", "educar", "provar"],
    ["educar", "provar", "educar", "conectar", "educar", "provar", "vender"],
    ["educar", "provar", "educar", "vender", "conectar", "provar", "vender"],
    ["vender", "educar", "vender", "provar", "vender", "conectar", "vender"],
  ];
  const usados: Record<Pilar, number> = { educar: 0, conectar: 0, provar: 0, vender: 0 };
  const temas: Record<Pilar, string[]> = {
    educar: embaralhar(TEMAS.educar, semente).map((f) => f(prod, pub, o.dor)),
    conectar: embaralhar(TEMAS.conectar, semente + 1).map((f) => f(prod, pub, o.dor)),
    provar: embaralhar(TEMAS.provar, semente + 2).map((f) => f(prod, pub, o.dor)),
    vender: embaralhar(TEMAS.vender, semente + 3).map((f) => f(prod, pub, o.dor)),
  };
  const formatos = embaralhar(FORMATOS, semente + 4);
  const out: DiaPlano[] = [];
  for (let d = 0; d < 30; d++) {
    const semana = Math.floor(d / 7);
    const pilar = peso[Math.min(3, semana)][d % 7];
    const lista = temas[pilar];
    const tema = lista[usados[pilar]++ % lista.length];
    out.push({ dia: d + 1, semana: Math.min(4, semana + 1), pilar, formato: formatos[d % formatos.length], tema: usados[pilar] > lista.length ? `${tema} (outro ângulo)` : tema, chamada: CHAMADAS[pilar] });
  }
  return out;
}

export function calendarioParaTexto(c: readonly DiaPlano[]): string {
  return c.map((d) => `Dia ${d.dia} · ${d.pilar} · ${d.formato}\n  ${d.tema}\n  Chamada: ${d.chamada}`).join("\n\n");
}

/* ------------------------------------------------------------------ textos */
export function copyAida(o: Oferta): string {
  return [
    `ATENÇÃO: ${maiuscula(ponto(lim(o.dor, `Cansado de perder tempo com ${o.produto || "isso"}?`)))}?`,
    `INTERESSE: ${maiuscula(lim(o.produto, "O produto"))} foi feito para ${lim(o.publico, "quem precisa")}. Objetivo: ${lim(o.beneficio, "avançar com clareza")}.`,
    `DESEJO: Imagine ${ponto(lim(o.beneficio, "ter o próximo passo claro"))}, com um caminho passo a passo e sem enrolação.`,
    `AÇÃO: ${lim(o.oferta, "Conheça a oferta")}. ${lim(o.cta, "Clique no link e comece hoje")}.`,
  ].join("\n\n");
}

export function copyPas(o: Oferta): string {
  return [
    `PROBLEMA: ${maiuscula(ponto(lim(o.dor, "Você sabe que precisa mudar, mas não sabe por onde começar")))}.`,
    `AGITAÇÃO: Quanto mais tempo passa assim, mais cansativo fica. Tentar sozinho, sem um método, costuma custar tempo e motivação.`,
    `SOLUÇÃO: ${maiuscula(lim(o.produto, "Nosso produto"))} reúne ${lim(o.beneficio, "o caminho em passos curtos")} para ${lim(o.publico, "você")}. ${lim(o.oferta, "")}`.trim(),
    lim(o.cta, "Clique no link e veja como funciona."),
  ].join("\n\n");
}

export function copyBab(o: Oferta): string {
  return [
    `ANTES: ${maiuscula(ponto(lim(o.dor, "Tudo parece solto e sem direção")))}.`,
    `DEPOIS: ${maiuscula(ponto(lim(o.beneficio, "Um plano claro, com próximos passos que cabem na sua semana")))}.`,
    `PONTE: ${maiuscula(lim(o.produto, "O produto"))} leva você de um ponto ao outro, em etapas. ${lim(o.oferta, "")}`.trim(),
    lim(o.cta, "Veja como funciona no link."),
  ].join("\n\n");
}

export type Email = { dia: number; assunto: string; corpo: string };

/** Sequência de 5 e-mails: boas-vindas, valor, história, dúvidas e oferta com prazo real. Troque os trechos entre colchetes pelo que é verdade no seu caso. */
export function sequenciaEmails(o: Oferta): Email[] {
  const prod = lim(o.produto, "o produto");
  const marca = lim(o.marca, "sua marca");
  const pub = lim(o.publico, "você");
  return [
    { dia: 0, assunto: `Bem-vindo(a)! Comece por aqui`, corpo: `Olá!\n\nObrigado por entrar. Eu sou [seu nome], da ${marca}. Aqui vão as 3 coisas que mais ajudam ${pub} no começo:\n\n1. [dica 1]\n2. [dica 2]\n3. [dica 3]\n\nResponda este e-mail contando sua maior dificuldade. Eu leio cada resposta.\n\n[seu nome]` },
    { dia: 2, assunto: `Um erro comum (e o jeito simples de evitar)`, corpo: `Olá!\n\nUm erro que vejo bastante: [erro]. Isso acontece porque [motivo]. O que costuma funcionar melhor: [solução em 3 passos].\n\nTeste esta semana e me conte.\n\n[seu nome]` },
    { dia: 4, assunto: `Como eu cheguei até aqui`, corpo: `Olá!\n\n[Conte, em poucas linhas e com fatos verdadeiros, de onde você partiu, o que deu errado e o que aprendeu.]\n\nFoi desse caminho que nasceu ${prod}.\n\n[seu nome]` },
    { dia: 6, assunto: `Perguntas sobre ${prod}`, corpo: `Olá!\n\nAs dúvidas mais comuns:\n\n• É para mim? ${maiuscula(prod)} é para ${pub}. Não é para quem [quem não deve comprar].\n• Quanto tempo preciso? [tempo real].\n• E se eu não gostar? [política de reembolso real].\n\nSe a sua dúvida não está aqui, responda este e-mail.\n\n[seu nome]` },
    { dia: 8, assunto: `${maiuscula(prod)}: as condições e o prazo`, corpo: `Olá!\n\n${lim(o.oferta, "Estão abertas as inscrições.")}\n\nO que está incluído: [lista].\nCondição: [valor e forma de pagamento].\nPrazo: [data real, ou apague esta linha se não houver].\n\n${lim(o.cta, "Veja os detalhes no link")}: [link].\n\n[seu nome]` },
  ];
}

export function bioEHashtags(o: Pick<Oferta, "produto" | "publico">): { bio: string[]; hashtags: string[] } {
  const prod = lim(o.produto, "meu trabalho");
  const palavras = prod.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9]+/).filter((w) => w.length > 3);
  return {
    bio: [
      `Ajudo ${lim(o.publico, "pessoas")} com ${prod}.`,
      `${maiuscula(prod)} sem complicar: dicas práticas toda semana.`,
      `Conteúdo útil sobre ${prod}. Comece pelo link abaixo.`,
    ],
    hashtags: [...new Set([...palavras.map((w) => `#${w}`), ...palavras.slice(0, 2).map((w) => `#${w}dicas`), "#dicaspraticas", "#aprendizado"])].slice(0, 8),
  };
}

/* ------------------------------------------------------------------ honestidade */
export type Alerta = { trecho: string; regra: string; dica: string; nivel: "grave" | "atencao" };

const REGRAS: { regra: string; nivel: "grave" | "atencao"; re: RegExp; dica: string }[] = [
  { regra: "Resultado garantido", nivel: "grave", re: /(?:resultado|sucesso|lucro|renda|ganho|retorno|emagrecimento|aprova[çc][ãa]o)s?\s+(?:100\s*%\s*)?garantid[oa]s?|garanto\s+(?:que\s+)?(?:você|voce|seu|sua|resultado|lucro|renda)|100\s*%\s*garantid[oa]/i, dica: "Ninguém garante o resultado de outra pessoa. Garanta o que você controla: o reembolso, o suporte, o conteúdo." },
  { regra: "Promessa de dinheiro rápido", nivel: "grave", re: /(?:ganhe|fature|lucre|fa[çc]a|receba)\s+(?:até\s+)?(?:r\$\s?[\d.,]+|\d[\d.,]*\s*mil|\d[\d.,]*\s*reais)[^.!?\n]{0,30}(?:em|por|na|no)\s+\d+\s*(?:dias?|semanas?|horas?|minutos?)|renda\s+extra\s+(?:f[áa]cil|garantida|r[áa]pida)|fique\s+rico|enrique[çc]a/i, dica: "Promessa de ganho com prazo é enganosa. Descreva o que a pessoa vai aprender e fazer, não quanto vai ganhar." },
  { regra: "Sem esforço", nivel: "grave", re: /sem\s+(?:esfor[çc]o|trabalho|sair\s+do\s+sof[áa]|nenhum\s+esfor[çc]o)|(?:f[áa]cil\s+e\s+r[áa]pido|r[áa]pido\s+e\s+f[áa]cil)|dinheiro\s+f[áa]cil/i, dica: "Prometer facilidade total perde a confiança de quem já tentou. Diga o esforço real." },
  { regra: "Promessa de saúde", nivel: "grave", re: /\b(?:cura|curar|cure|milagre|milagroso)\b|emagre[çc]a\s+\d+\s*kg|perca\s+\d+\s*(?:kg|quilos)|sem\s+dieta\s+(?:e\s+)?sem\s+exerc[íi]cio/i, dica: "Alegações de saúde exigem base científica e, em muitos casos, autorização. Fale de hábitos e deixe o diagnóstico com profissional." },
  { regra: "Escassez ou urgência", nivel: "atencao", re: /[úu]ltimas?\s+(?:vagas?|unidades?)|s[óo]\s+hoje|acaba\s+hoje|corra|restam\s+(?:apenas\s+)?\d+|oferta\s+rel[âa]mpago|contagem\s+regressiva/i, dica: "Só use se for verdade (vagas ou prazo que existem de fato). Escassez inventada é prática enganosa." },
  { regra: "Número sem fonte", nivel: "atencao", re: /\b\d{2,3}\s*%\s*(?:dos|das|de)\s+\w+/i, dica: "Percentuais precisam de fonte. Cite onde foi medido ou tire o número." },
  { regra: "Superlativo sem prova", nivel: "atencao", re: /\b(?:o|a)\s+(?:melhor|maior|[úu]nico|[úu]nica)\s+[^.!?\n]{0,30}(?:do\s+(?:brasil|mundo)|do\s+mercado|que\s+existe)|n[úu]mero\s+1|n[ºo]\s*1\b/i, dica: "Afirmar que é o melhor exige comprovação. Diga o que você faz de diferente." },
  { regra: "Depoimento ou prova não verificável", nivel: "atencao", re: /\b(?:milhares|centenas)\s+de\s+(?:alunos|clientes|pessoas)|mais\s+de\s+\d[\d.]*\s+(?:alunos|clientes|vendas)/i, dica: "Só cite quantidades que você consegue comprovar hoje." },
];

export function checarHonestidade(texto: string): Alerta[] {
  const out: Alerta[] = [];
  for (const r of REGRAS) {
    const g = new RegExp(r.re.source, r.re.flags.includes("g") ? r.re.flags : r.re.flags + "g");
    for (const m of texto.matchAll(g)) {
      if (out.length >= 40) return out;
      out.push({ trecho: m[0].trim().slice(0, 80), regra: r.regra, dica: r.dica, nivel: r.nivel });
    }
  }
  return out;
}

/** 100 sem alertas; cada alerta grave tira 25 e cada alerta de atenção, 8. */
export function notaDeHonestidade(a: readonly Alerta[]): number {
  return Math.max(0, 100 - a.reduce((s, x) => s + (x.nivel === "grave" ? 25 : 8), 0));
}
