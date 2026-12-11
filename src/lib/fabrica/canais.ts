import { embaralhar, hash, maiuscula, umaLinha } from "./texto";

/**
 * Canais “dark” (sem rosto: narração com imagens, arquivo, mapas ou animação, muitas vezes de mistério e casos
 * sombrios) e canais de história. Aqui moram o método, as ideias, o esqueleto de roteiro e a checagem.
 * Nada daqui inventa fato: o esqueleto traz lacunas entre [colchetes] para você preencher com fonte, e a checagem
 * aponta o que costuma dar problema (citação sem fonte, acusação a pessoa real, música sem licença, clickbait falso).
 */

export type TipoCanal = "dark" | "historia";

export type Playbook = {
  nome: string;
  resumo: string;
  formatos: string[];
  estrutura: { parte: string; peso: number; dica: string }[];
  pesquisa: string[];
  producao: string[];
  riscos: string[];
  metricas: string[];
  erros: string[];
};

export const CANAIS: Record<TipoCanal, Playbook> = {
  dark: {
    nome: "Canal dark (sem rosto)",
    resumo:
      "Canal em que ninguém aparece: a voz narra sobre imagens de arquivo, mapas, animação ou vídeos licenciados. “Dark” aqui significa sem rosto, e muitas vezes sobre mistério, casos reais, lendas e curiosidades sombrias. Dá para fazer bem sozinho, mas a plataforma e o público premiam trabalho original e verdadeiro, não vídeo repetido em massa.",
    formatos: ["Documentário narrado de um caso ou lenda (8 a 15 min)", "Explicador com mapas e linha do tempo", "Lista comentada (“fatos verificados sobre…”)", "Mito x registro: o que está documentado e o que é boato", "Shorts de um fato só, com a fonte na tela"],
    estrutura: [
      { parte: "Gancho (0 a 15 s)", peso: 8, dica: "Comece pela cena ou pela pergunta mais forte e prometa o que o vídeo vai esclarecer. Não revele tudo, e não minta." },
      { parte: "Contexto", peso: 17, dica: "Quando, onde e quem, em poucas frases. Dê ao espectador o mapa mental." },
      { parte: "Desenvolvimento em 3 atos", peso: 50, dica: "Cada ato termina com uma pergunta aberta que o próximo ato responde. Alterne fato documentado e análise." },
      { parte: "Virada ou explicação provável", peso: 15, dica: "Diga o que as evidências sustentam, o que é hipótese e o que ninguém sabe." },
      { parte: "Fechamento e fontes", peso: 10, dica: "Resuma em uma frase, cite as fontes (também na descrição) e convide ao próximo vídeo." },
    ],
    pesquisa: ["Parta de fonte primária ou de reportagem com nome e data; boato de fórum não é fonte.", "Anote cada afirmação com a fonte ao lado, para ter de onde citar.", "Separe o que foi provado em juízo, o que é suspeita e o que é lenda.", "Confira datas, nomes e números em duas fontes independentes."],
    producao: ["Roteiro escrito e cronometrado (cerca de 150 palavras por minuto)", "Voz: a sua, ou voz sintética identificada como tal; nunca imitar a voz de uma pessoa real", "Imagens: domínio público, Creative Commons com atribuição, arquivos abertos ou material que você tem licença para usar", "Trilha: biblioteca com licença clara; guarde o comprovante", "Edição com cortes a cada 3 a 6 segundos, legenda e fonte na tela", "Miniatura legível em tamanho pequeno e título que cumpre o que promete"],
    riscos: [
      "Reutilizar clipes, músicas ou narração de outros sem licença gera derrubada, strike e perda de monetização.",
      "Vídeo feito em série, repetido ou sem acréscimo original pode não ser monetizado; as regras mudam, leia a política atual do YouTube.",
      "Acusar uma pessoa real de crime sem condenação ou fonte pode ser difamação. Use “segundo a investigação” e cite.",
      "Imagens reais de violência, de vítimas ou de menores exigem cuidado: borre, resuma, respeite a família.",
      "Conteúdo realista criado ou alterado por IA deve ser identificado conforme a regra atual da plataforma.",
    ],
    metricas: ["Retenção média e o ponto exato da queda", "Taxa de cliques da miniatura", "Inscritos ganhos por vídeo", "Comentários que corrigem um fato (corrija no vídeo fixado)"],
    erros: ["Título que promete um final que o vídeo não tem", "Fato chocante sem fonte", "Narração monótona sem pausas", "Trilha alta que cobre a voz", "Mesmo roteiro com outro tema"],
  },
  historia: {
    nome: "Canal de história",
    resumo:
      "Canal que explica o passado com método: o que as fontes dizem, onde os historiadores discordam e o que é lenda. A força está na clareza narrativa e na confiança: o público volta quando percebe que você não inventa nem exagera.",
    formatos: ["Narrativa de um episódio (10 a 20 min)", "Linha do tempo e mapas animados", "Mito x fato", "Biografia curta de uma pessoa e do seu contexto", "O cotidiano de uma época", "Shorts: um documento, uma data, uma curiosidade com fonte"],
    estrutura: [
      { parte: "Gancho (0 a 20 s)", peso: 8, dica: "Uma cena, um documento ou uma pergunta que o episódio responde. Prometa só o que o vídeo cumpre." },
      { parte: "Contexto do período", peso: 17, dica: "Situe no tempo e no espaço; explique o que as pessoas de então sabiam e acreditavam, sem julgar com a régua de hoje." },
      { parte: "Os fatos em ordem", peso: 35, dica: "Cronologia clara, com datas e lugares; cada afirmação importante com a fonte dita em voz ou na tela." },
      { parte: "Causas e consequências", peso: 20, dica: "Mais de uma causa; mostre o que mudou depois e o que não mudou." },
      { parte: "Versões e debates", peso: 12, dica: "Onde as fontes divergem, apresente as versões e o que as evidências sustentam." },
      { parte: "Fechamento e fontes", peso: 8, dica: "Resuma em uma frase, liste as fontes e indique leitura para quem quiser aprofundar." },
    ],
    pesquisa: ["Distinga fonte primária (documento da época) de secundária (historiador depois).", "Prefira livros e artigos de historiadores a vídeos e sites sem autoria.", "Anote autor, obra, ano e página de cada informação.", "Confira nomes, datas e lugares em obras de referência e diga quando as fontes discordam.", "Cuidado com o anacronismo: não aplique conceitos e valores de hoje ao passado como se fossem da época."],
    producao: ["Roteiro com as fontes anotadas ao lado de cada trecho", "Mapas e imagens de arquivos abertos: Wikimedia Commons, Internet Archive, bibliotecas e museus com licença aberta", "Pinturas e gravuras antigas costumam ser domínio público; fotografias recentes e reproduções de museus, nem sempre: confira a licença", "Legenda de cada imagem com origem e data; avise quando uma imagem é ilustração e não registro da época", "Fontes na descrição e, nos pontos delicados, na tela", "Corrija publicamente os erros apontados"],
    riscos: [
      "Citação atribuída a alguém sem fonte primária é o erro mais comum: se não achar de onde veio, não use.",
      "Temas sensíveis (genocídios, escravidão, guerras, violência sexual) pedem respeito: sem apologia, sem detalhe gráfico gratuito, com o contexto e as vítimas em primeiro plano.",
      "Estereótipos sobre povos, religiões e etnias magoam e distorcem. Descreva ações e contextos, não “essência” de um povo.",
      "Teoria da conspiração e “o que escondem de você” enganam; apresente só o que as fontes sustentam.",
      "Imagem de IA que parece fotografia da época precisa ser identificada como ilustração.",
    ],
    metricas: ["Retenção por trecho (onde as pessoas saem)", "Comentários com correções e fontes novas", "Tempo assistido por inscrito", "Playlists por período ou tema"],
    erros: ["Dizer “todos os historiadores concordam” sem que seja verdade", "Misturar lenda e fato sem avisar", "Datas e números sem fonte", "Julgar o passado só com os valores de hoje", "Título sensacionalista que contradiz o conteúdo"],
  },
};

/* ---------------------------------------------------------------- ideias */
export type IdeiaCanal = { titulo: string; formato: string };

const IDEIAS: Record<TipoCanal, { formato: string; modelos: ((t: string) => string)[] }[]> = {
  dark: [
    { formato: "Caso documentado", modelos: [(t) => `O caso de ${t}: o que está documentado`, (t) => `${maiuscula(t)}: a linha do tempo, sem boato`] },
    { formato: "Lenda x registro", modelos: [(t) => `${maiuscula(t)}: lenda, registro e explicação provável`, (t) => `O que é verdade e o que é lenda em ${t}`] },
    { formato: "Mistério explicado", modelos: [(t) => `${maiuscula(t)}: o mistério que a ciência explicou`, (t) => `Por que ${t} ainda assusta (e o que realmente se sabe)`] },
    { formato: "Teorias avaliadas", modelos: [(t) => `As teorias sobre ${t}, avaliadas uma a uma`, (t) => `O que as evidências sustentam sobre ${t}`] },
    { formato: "Lista verificada", modelos: [(t) => `Fatos verificados sobre ${t}`, (t) => `O que quase todo mundo erra sobre ${t}`] },
    { formato: "Documentário narrado", modelos: [(t) => `${maiuscula(t)} em dez minutos: documentário narrado`, (t) => `Os arquivos sobre ${t}: o que dizem`] },
    { formato: "Psicologia do caso", modelos: [(t) => `A psicologia por trás de ${t}`, (t) => `Por que ${t} nos fascina`] },
    { formato: "Mídia e boatos", modelos: [(t) => `${maiuscula(t)}: o que a mídia errou e o que se confirmou`, (t) => `Como investigar ${t} sem cair em boato`] },
    { formato: "Short de um fato", modelos: [(t) => `Um fato verificado sobre ${t}, em 30 segundos`, (t) => `${maiuscula(t)}: o detalhe que quase ninguém conhece`] },
  ],
  historia: [
    { formato: "Episódio narrado", modelos: [(t) => `O dia em que ${t}`, (t) => `${maiuscula(t)}: o que aconteceu, em ordem`] },
    { formato: "Mito x fato", modelos: [(t) => `Mito ou fato? O que as fontes dizem sobre ${t}`, (t) => `${maiuscula(t)}: o erro mais repetido`] },
    { formato: "Causas e consequências", modelos: [(t) => `Por que ${t} aconteceu e o que mudou depois`, (t) => `As causas de ${t}, uma a uma`] },
    { formato: "Linha do tempo", modelos: [(t) => `${maiuscula(t)} em linha do tempo`, (t) => `${maiuscula(t)} explicado em mapas`] },
    { formato: "Gente de carne e osso", modelos: [(t) => `Quem eram as pessoas por trás de ${t}`, (t) => `${maiuscula(t)} pelos olhos de quem viveu`] },
    { formato: "Cotidiano", modelos: [(t) => `Como se vivia no tempo de ${t}`, (t) => `O dia a dia em ${t}: comida, trabalho e fé`] },
    { formato: "Documentos", modelos: [(t) => `Os documentos que contam ${t}`, (t) => `O que as fontes primárias dizem sobre ${t}`] },
    { formato: "Debate historiográfico", modelos: [(t) => `O que os historiadores ainda debatem sobre ${t}`, (t) => `As versões de ${t} e o que as evidências sustentam`] },
    { formato: "Lições sem anacronismo", modelos: [(t) => `O que ${t} nos ensina sobre hoje (sem anacronismo)`, (t) => `${maiuscula(t)} e o que mudou desde então`] },
    { formato: "Short com fonte", modelos: [(t) => `${maiuscula(t)}: um documento, uma data, uma curiosidade`, (t) => `Um fato de ${t} que pouca gente sabe (com a fonte)`] },
  ],
};

/** Ideias de vídeo para o tema, sempre as mesmas para a mesma rodada. */
export function ideiasCanal(tipo: TipoCanal, tema: string, rodada: number, n = 12): IdeiaCanal[] {
  const t = umaLinha(tema, 80).toLowerCase();
  if (t.length < 3) return [];
  const semente = hash(`${tipo}|${t}`) + rodada * 7919;
  const out: IdeiaCanal[] = [];
  for (const g of embaralhar(IDEIAS[tipo], semente)) {
    const modelos = embaralhar(g.modelos, semente + g.formato.length);
    out.push({ formato: g.formato, titulo: modelos[0](t) });
    if (out.length < n && modelos[1]) out.push({ formato: g.formato, titulo: modelos[1](t) });
  }
  return out.slice(0, n);
}

/* ---------------------------------------------------------------- roteiro */
/**
 * Esqueleto de narração. Cada lacuna entre [colchetes] pede um fato com fonte: o MAXIMUS não inventa o conteúdo.
 * Quanto mais minutos, mais blocos de desenvolvimento.
 */
export function roteiroCanal(tipo: TipoCanal, tema: string, minutos: number): string[] {
  const t = umaLinha(tema, 80) || "o tema";
  const atos = Math.max(1, Math.min(5, Math.round(minutos / 3)));
  const L: string[] = [];
  if (tipo === "historia") {
    L.push(`[Uma cena, um documento ou uma pergunta forte sobre ${t}, que o vídeo vai responder].`);
    L.push(`Neste vídeo você vai ver o que as fontes realmente dizem sobre ${t}, onde os historiadores discordam e o que é lenda.`);
    L.push(`Para entender, precisamos voltar a [ano e lugar], quando [situação da época, com a fonte].`);
    L.push(`Naquele tempo, as pessoas [o que sabiam e acreditavam, sem julgar com os valores de hoje].`);
    for (let i = 1; i <= atos; i++) {
      L.push(`Primeiro, vamos aos fatos${atos > 1 ? ` (parte ${i})` : ""}: [o que aconteceu, com data, lugar e a fonte: autor, obra e ano].`);
      L.push(`[Detalhe que mostra o que as pessoas viveram, vindo de um documento ou de um historiador citado].`);
      if (i < atos) L.push(`Mas isso levanta uma pergunta: [pergunta que a próxima parte responde].`);
    }
    L.push(`Quais foram as causas? [Causa 1, com fonte]. [Causa 2, com fonte]. Raramente há uma só.`);
    L.push(`E depois? [O que mudou e o que não mudou, com fonte].`);
    L.push(`Sobre este ponto, as fontes divergem: [versão A, quem a defende e em que se apoia] e [versão B]. O que as evidências sustentam é [conclusão cuidadosa, sem exagero].`);
    L.push(`Resumindo: [uma frase que fecha o episódio]. As fontes estão na descrição do vídeo.`);
    L.push(`Se quiser aprofundar, leia [obra de referência]. Inscreva-se para o próximo episódio.`);
  } else {
    L.push(`[A cena ou a pergunta mais forte do caso de ${t}, sem revelar o final].`);
    L.push(`Neste vídeo vamos separar o que está documentado do que é boato sobre ${t}.`);
    L.push(`Os fatos começam em [data e lugar], quando [o que aconteceu, com a fonte].`);
    for (let i = 1; i <= atos; i++) {
      L.push(`${i === 1 ? "Primeiro" : "Depois"}: [fato documentado, com fonte e data].`);
      L.push(`[Detalhe concreto que prende a atenção, vindo de reportagem, processo ou arquivo citado].`);
      if (i < atos) L.push(`Só que havia um problema: [pergunta aberta que o próximo trecho responde].`);
    }
    L.push(`O que se sabe com certeza: [fatos confirmados]. O que é suspeita: [hipóteses, ditas como hipóteses]. O que ninguém sabe: [lacunas].`);
    L.push(`Segundo a investigação, [conclusão cuidadosa, sem acusar ninguém além do que consta em decisão ou fonte].`);
    L.push(`Resumindo: [uma frase]. As fontes estão na descrição. Se este caso te interessou, o próximo vídeo vai te mostrar [tema relacionado].`);
  }
  return L;
}

/** Duração aproximada do esqueleto preenchido, para o usuário saber quantas palavras escrever. */
export const palavrasParaMinutos = (minutos: number) => Math.round(Math.max(1, minutos) * 150);

/* ---------------------------------------------------------------- checagem */
export type AlertaCanal = { trecho: string; regra: string; dica: string; nivel: "grave" | "atencao" };

const REGRAS_COMUNS: { regra: string; nivel: "grave" | "atencao"; re: RegExp; dica: string }[] = [
  { regra: "Citação atribuída a alguém", nivel: "atencao", re: /(?:disse|afirmou|escreveu|declarou|gritou|respondeu)\s*:?\s*[“"«][^”"»]{8,}[”"»]/i, dica: "Só use a citação se achar a fonte primária (documento, discurso gravado, livro com página). Citação famosa muitas vezes é falsa; sem fonte, parafraseie e diga que é versão." },
  { regra: "Absoluto sem prova", nivel: "atencao", re: /\btodos os historiadores|\bnenhum historiador|\bninguém (?:nunca )?(?:sabe|soube|viu|explicou)|\bsem (?:nenhuma )?d[úu]vida alguma|\bfoi (?:cientificamente )?provado que\b|\bjamais existiu\b/i, dica: "Troque por o que as fontes mostram e o grau de consenso: “a maioria dos historiadores”, “não há evidência de”." },
  { regra: "Gancho de conspiração", nivel: "atencao", re: /o que (?:eles|os livros|a escola|a mídia|o governo) (?:n[ãa]o )?(?:te |lhe )?(?:contam|conta|escondem|esconde|querem que você saiba)|verdade (?:escondida|proibida)|censurad[oa]s? (?:pel|pelo|pela)/i, dica: "Promessa de “segredo escondido” só é honesta se o vídeo trouxer prova. Diga o que as fontes mostram." },
  { regra: "Clickbait que pode enganar", nivel: "atencao", re: /voc[êe] n[ãa]o vai acreditar|chocante|vai te chocar|proibid[oa]|o que aconteceu depois vai te/i, dica: "Título e gancho precisam cumprir o que prometem. Use um gancho verdadeiro e específico." },
  { regra: "Acusação a pessoa real", nivel: "grave", re: /(?<![\p{L}])(?:é|foi|era|são|foram)\s+(?:(?:o|a|um|uma)\s+)?(?:culpad[oa]s?|assassin[oa]s?|estuprador(?:es)?|ladr(?:[ãa]o|[õo]es|[oa]s?)|criminos[oa]s?)\b/iu, dica: "Afirmar que uma pessoa real cometeu um crime sem condenação, ou sem citar a fonte, pode ser difamação. Escreva “segundo a acusação”, “foi condenado em [data]” ou “a investigação apontou”." },
  { regra: "Estereótipo sobre um povo", nivel: "grave", re: /\b(?:ra[çc]a\s+inferior|povos?\s+(?:selvagens?|primitivos?|b[áa]rbaros?|atrasados?)|(?:judeus|[áa]rabes|negros|ind[íi]genas|ciganos|asi[áa]ticos)\s+(?:s[ãa]o|eram)\s+(?:todos\s+)?(?:\w+\s+)?(?:ladr[õo]es|preguiçosos|violentos|trapaceiros|sujos))\b/i, dica: "Descreva ações, causas e contextos; nunca uma “natureza” de um povo, religião ou etnia." },
  { regra: "Tema sensível", nivel: "atencao", re: /\b(?:genoc[íi]dio|holocausto|escravid[ãa]o|escravizad[oa]s?|massacre|estupro|tortura|abuso\s+sexual|suic[íi]dio|linchamento)\b/i, dica: "Trate com respeito: contexto e vítimas em primeiro plano, sem detalhe gráfico gratuito e sem apologia. Para suicídio, evite métodos e indique ajuda (CVV 188)." },
  { regra: "Música ou imagem de terceiros", nivel: "atencao", re: /\b(?:trilha|m[úu]sica|trecho|cena|clipe|imagens?)\s+(?:d[oa]s?|de)\s+(?:filme|s[ée]rie|document[áa]rio|banda|cantor[a]?|globo|netflix|disney|hbo)\b|sem\s+direitos?\s+autorais?\s+(?:porque|pois)\s+(?:est[áa]|é)\s+(?:no\s+)?(?:fair use|uso justo)/i, dica: "Use só material seu, de domínio público, com licença aberta ou licenciado. “Fair use” não é permissão automática; guarde o comprovante da licença." },
  { regra: "Voz ou rosto de pessoa real por IA", nivel: "grave", re: /(?:voz|rosto|imagem)\s+(?:d[eoa]s?\s+)?(?:\w+\s+){0,3}(?:clonad[oa]|gerad[oa]\s+por\s+(?:ia|intelig[êe]ncia))|(?:imitando|clonando)\s+a\s+voz|deepfake/i, dica: "Não imite voz nem rosto de pessoa real. Conteúdo sintético realista deve ser identificado como tal." },
  { regra: "Superlativo sem fonte", nivel: "atencao", re: /\b(?:o|a)\s+(?:maior|pior|mais\s+(?:cruel|sangrent[oa]|misterios[oa])|[úu]nic[oa])\s+(?:\w+\s+){0,3}(?:da\s+hist[óo]ria|de\s+todos\s+os\s+tempos|do\s+mundo)/i, dica: "Superlativos históricos precisam de critério e fonte (maior em quê? segundo quem?)." },
];

const TEM_FONTE = /\b(?:fonte|fontes|segundo|de acordo com|conforme|registr[oa]|document[oa]s?|arquivo|cr[ôo]nica|obra|livro|historiador|processo|reportagem|p[áa]g\.|\(\d{4}\))/i;
const TEM_INCERTEZA = /\b(?:lenda|boato|hip[óo]tese|supostamente|segundo a tradi[çc][ãa]o|n[ãa]o h[áa] consenso|fontes divergem|n[ãa]o se sabe|historiadores debatem|provavelmente|possivelmente|alegad[oa]|suspeita)\b/i;

export function checarCanal(texto: string, tipo: TipoCanal): AlertaCanal[] {
  const out: AlertaCanal[] = [];
  for (const r of REGRAS_COMUNS) {
    const g = new RegExp(r.re.source, r.re.flags.includes("g") ? r.re.flags : r.re.flags + "g");
    for (const m of texto.matchAll(g)) {
      if (out.length >= 40) return out;
      out.push({ trecho: m[0].trim().slice(0, 90), regra: r.regra, dica: r.dica, nivel: r.nivel });
    }
  }
  const palavras = texto.trim() ? texto.trim().split(/\s+/).length : 0;
  if (palavras >= 60) {
    const datas = (texto.match(/\b(1\d{3}|20\d{2})\b|\b\d{1,3}(?:\.\d{3})+\b/g) ?? []).length;
    if (datas >= 2 && !TEM_FONTE.test(texto)) out.push({ trecho: `${datas} datas ou números`, regra: "Datas e números sem fonte", dica: "Diga de onde vêm (autor, obra, documento) e ponha as fontes na descrição.", nivel: "atencao" });
    if (!TEM_INCERTEZA.test(texto)) out.push({ trecho: "(texto inteiro)", regra: "Nada marcado como incerto", dica: tipo === "historia" ? "Em história quase sempre há ponto debatido ou lenda. Diga o que é incerto e o que é lenda." : "Separe o que está documentado do que é suspeita e do que é boato.", nivel: "atencao" });
  }
  const pendentes = (texto.match(/\[[^\]\n]{3,}\]/g) ?? []).length;
  if (pendentes) out.push({ trecho: `${pendentes} lacuna${pendentes > 1 ? "s" : ""} entre colchetes`, regra: "Roteiro ainda tem lacunas", dica: "Preencha cada [lacuna] com um fato e a fonte antes de gravar.", nivel: "atencao" });
  return out;
}

/** 100 sem alertas; cada grave tira 25 e cada atenção, 8. */
export const notaDoCanal = (a: readonly AlertaCanal[]) => Math.max(0, 100 - a.reduce((s, x) => s + (x.nivel === "grave" ? 25 : 8), 0));

/** Checklist de produção e publicação, na ordem em que as coisas acontecem. */
export function checklistCanal(tipo: TipoCanal): string[] {
  const base = [
    "Tema e pergunta central definidos em uma frase",
    "Fontes reunidas e anotadas (autor, obra, ano, página ou link)",
    "Roteiro escrito, sem lacunas [ ], cronometrado",
    "Cada citação e cada número tem fonte; o incerto está marcado como incerto",
    "Imagens e trilha com licença guardada (domínio público, aberta ou comprada)",
    "Conteúdo sintético realista identificado como tal",
    "Narração gravada sem ruído; legenda revisada",
    "Miniatura legível no celular e título que cumpre o que promete",
    "Descrição com as fontes, capítulos e créditos de imagem e música",
    "Revisão final: acusa alguém sem fonte? trata o tema sensível com respeito?",
  ];
  return tipo === "historia" ? [...base, "Anacronismo checado: o que é valor de hoje e o que era da época", "Versões divergentes apresentadas quando existem"] : [...base, "Nomes de pessoas privadas e de menores protegidos", "Imagens de violência borradas ou evitadas"];
}
