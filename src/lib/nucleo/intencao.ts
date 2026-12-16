import type { ModeId } from "../security";
import { norm } from "../neural/texto";

/**
 * Inteligência contextual: lê o pedido e extrai o que importa para decidir COMO agir — intenção, objetivos, restrições,
 * complexidade, ferramentas que ajudariam e se há algo sensível (que exige aprovação). É determinística (sem modelo, sem
 * rede), então vale também quando a IA está fora do ar e é testável. Quando há modelo, o planejador usa esta análise como
 * ponto de partida e pode refiná-la; o que é sensível aqui NUNCA é relaxado pelo modelo.
 */
export type Intencao = "conversa" | "pergunta" | "pesquisa" | "planejamento" | "codigo" | "agenda" | "decisao" | "acao_sensivel";
export type Restricao = { tipo: "prazo" | "orcamento" | "formato" | "idioma" | "proibicao" | "escopo"; texto: string };

export type Analise = {
  texto: string;
  intencao: Intencao;
  objetivos: string[];
  restricoes: Restricao[];
  /** 0..1 */
  complexidade: number;
  sinais: string[];
  /** nomes de ferramentas que ajudariam (o planejador confere se existem) */
  ferramentas: string[];
  precisaFontes: boolean;
  /** o que há de sensível/irreversível no pedido: sempre passa por aprovação */
  sensivel: string[];
  multiEtapas: boolean;
  precisaPlano: boolean;
  modo: ModeId;
  urls: string[];
};

const SENSIVEL: [RegExp, string][] = [
  [/\b(envie|enviar|mande|mandar|dispare|disparar)\b.{0,40}\b(e-?mail|email|mensagem|whatsapp|sms|convite)\b/, "enviar mensagem a terceiros"],
  [/\b(publique|publicar|poste|postar|divulgue|divulgar)\b/, "publicar algo"],
  [/\b(apague|apagar|delete|deletar|exclua|excluir|remova|remover|limpe|limpar)\b.{0,40}\b(arquivo|pasta|conta|dados|tudo|banco|historico|backup)\b/, "apagar dados"],
  [/\b(pague|pagar|compre|comprar|transfira|transferir|assine|assinar|contrate|contratar)\b/, "gastar dinheiro ou assumir compromisso"],
  [/\b(desligue|desligar|reinicie|reiniciar|formate|formatar)\b.{0,20}\b(pc|computador|servidor|maquina)\b/, "desligar ou reiniciar máquina"],
  [/\b(senha|token|chave de api|api key|cartao|cvv|cpf)\b/, "envolve credenciais ou dados pessoais"],
  [/\b(demita|demitir|processe|processar|denuncie|denunciar)\b/, "ato com consequência para terceiros"],
];

const MODOS: [ModeId, RegExp][] = [
  ["treino", /\b(treino|academia|muscula\w*|hipertrofia|corrida|supino|agachamento|exercicio)\b/],
  ["nutricao", /\b(dieta|caloria\w*|macros?|proteina|nutri\w*|alimenta\w*|cardapio)\b/],
  ["sono", /\b(sono|dormir|insonia|acordar)\b/],
  ["mente", /\b(ansied\w*|foco|concentra\w*|procrastin\w*|estresse|motiva\w*)\b/],
  ["espiritualidade", /\b(oracao|rezar|terco|missa|biblia|deus|fe|virtude|confissao)\b/],
  ["financas", /\b(orcamento|divida\w*|invest\w*|poupan\w*|reserva de emergencia|salario|gastos?)\b/],
  ["carreira", /\b(carreira|entrevista|curriculo|emprego|promocao|trabalho)\b/],
  ["estudos", /\b(estud\w*|prova|vestibular|concurso|aprender|faculdade|curso)\b/],
  ["habitos", /\b(habito\w*|rotina|sequencia)\b/],
  ["planejador", /\b(planej\w*|meta\w*|cronograma|prazo|objetivo)\b/],
];

const PASSOS = /\b(depois|em seguida|logo apos|por fim|primeiro|segundo|terceiro|e tambem|alem disso|na sequencia|ao final)\b/;
const RACIOCINIO = /\b(compar\w*|analis\w*|por que|porque|estrateg\w*|otimiz\w*|prove|demonstr\w*|trade-?off|arquitet\w*|avali\w*|pros e contras|diagnostic\w*|priorize|decid\w*)\b/;
const CODIGO = /\b(codigo|programa\w*|funcao|bug|api|script|typescript|javascript|python|sql|react|refator\w*|teste unitario|deploy|endpoint)\b/;
const NUMERICO = /\d+\s*[-+*/x×^%]\s*\d+|\b\d+[.,]?\d*\s*(?:%|reais|r\$|kg|km|anos|meses|dias|horas)\b/;

function dividirObjetivos(t: string): string[] {
  const linhas = t.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  let partes: string[] = [];
  const itens = linhas.filter((l) => /^(\d+[.)]|[-*•])\s+/.test(l));
  if (itens.length >= 2) partes = itens.map((l) => l.replace(/^(\d+[.)]|[-*•])\s+/, ""));
  else {
    const n = t.replace(/\s+/g, " ");
    partes = n
      .split(/;\s+|\.\s+(?=[A-ZÀ-Ú])|\s+(?:e\s+)?(?:depois|em seguida|na sequência|por fim|ao final)\s*,?\s+/i)
      .map((p) => p.trim().replace(/^(?:primeiro|e|também|além disso)[,\s]+/i, ""));
  }
  const bons = partes.map((p) => p.replace(/[.!?]+$/, "").trim()).filter((p) => p.length >= 6);
  const uniq = [...new Set(bons)].slice(0, 6).map((p) => p.slice(0, 200));
  return uniq.length ? uniq : [t.replace(/\s+/g, " ").trim().slice(0, 200)];
}

function extrairRestricoes(t: string): Restricao[] {
  const n = norm(t);
  const r: Restricao[] = [];
  const add = (tipo: Restricao["tipo"], texto: string) => {
    if (!r.some((x) => x.tipo === tipo && x.texto === texto)) r.push({ tipo, texto: texto.trim().slice(0, 80) });
  };
  let m: RegExpExecArray | null;
  if ((m = /\b(ate\s+(?:o\s+dia\s+)?\d{1,2}\/\d{1,2}|ate\s+(?:segunda|terca|quarta|quinta|sexta|sabado|domingo|amanha|hoje|o fim d[oa]\s+\w+)|em\s+\d{1,3}\s+(?:dias?|semanas?|meses|horas?|minutos?)|ate\s+\d{1,2}h\d{0,2}|nesta semana|ate o fim do mes)\b/.exec(n))) add("prazo", m[1]);
  if ((m = /\b(sem gastar(?:\s+nada)?|de graca|gratis|sem custo|no maximo\s+r?\$?\s*\d[\d.,]*|orcamento de\s+r?\$?\s*\d[\d.,]*|ate\s+r\$\s*\d[\d.,]*)/.exec(n))) add("orcamento", m[1]);
  if ((m = /\b(em\s+(?:topicos|tabela|lista|poucas linhas|uma pagina|um paragrafo)|curto|resumido|detalhado|passo a passo|em markdown)\b/.exec(n))) add("formato", m[1]);
  if ((m = /\b(em\s+(?:portugues|ingles|espanhol))\b/.exec(n))) add("idioma", m[1]);
  for (const p of n.matchAll(/\b(nao|sem|nunca)\s+(publique|envie|mande|apague|compre|pague|use|mencione|altere|mexa em)\b([^.;,]{0,50})/g)) add("proibicao", `${p[1]} ${p[2]}${p[3]}`);
  if ((m = /\b(apenas|somente|so)\s+(?:sobre|com|no|na|em)\s+([^.;,]{3,50})/.exec(n))) add("escopo", `${m[1]} ${m[2]}`);
  return r;
}

export function analisar(pedido: string): Analise {
  const texto = pedido.replace(/\s+/g, " ").trim().slice(0, 2000);
  const n = norm(texto);
  const sinais: string[] = [];
  const urls = [...texto.matchAll(/https?:\/\/[^\s)>\]"']+/g)].map((m) => m[0].replace(/[.,;:!?]+$/, "")).slice(0, 3);
  const sensivel = SENSIVEL.filter(([re]) => re.test(n)).map(([, d]) => d);
  const objetivos = dividirObjetivos(pedido);
  const multiEtapas = objetivos.length > 1 || PASSOS.test(n);

  let intencao: Intencao = "conversa";
  if (sensivel.length) intencao = "acao_sensivel";
  else if (CODIGO.test(n)) intencao = "codigo";
  else if (/\b(agende|agendar|marque|marcar|lembrete|calendario|compromisso|reuniao)\b/.test(n)) intencao = "agenda";
  else if (/\b(pesquis\w*|busque|buscar|procure|fontes?|referencias?|segundo (?:a|o)|noticias?|o que diz)\b/.test(n)) intencao = "pesquisa";
  else if (/\b(devo|vale a pena|qual (?:a )?melhor|decidir|escolher entre|ou\s+\w+\s*\?)\b/.test(n)) intencao = "decisao";
  else if (/\b(plano|planeje|planejar|cronograma|roteiro|organize|estrategia|passo a passo|montar?)\b/.test(n)) intencao = "planejamento";
  else if (texto.length < 40 && /^(oi|ola|bom dia|boa tarde|boa noite|e ai|opa|tudo bem|obrigad[oa]|valeu|ate logo)\b/.test(n)) intencao = "conversa";
  else if (/\?\s*$/.test(texto) || /^(o que|qual|quais|quem|quando|onde|por que|porque|como|quanto|quantos?)\b/.test(n)) intencao = "pergunta";
  sinais.push(`intenção: ${intencao}`);

  const ferramentas: string[] = [];
  const precisaFontes = /\b(fontes?|referencias?|segundo|citacao|cite|livro|autor|obra|biblioteca|estudo\w*|de acordo com|prove com)\b/.test(n) || intencao === "pesquisa";
  if (precisaFontes || /\b(conceito|filosofia|virtude|santo|classico|obra)\b/.test(n)) ferramentas.push("biblioteca.buscar");
  if (urls.length) ferramentas.push("web.ler");
  else if (/\b(pesquis\w*|noticias?|atual(?:idade)?|hoje|recente|wikipedia|quem foi|o que e|biografia|historia de)\b/.test(n)) ferramentas.push("web.buscar");
  if (NUMERICO.test(n) && /\b(calcul\w*|quanto|quantos?|soma|total|media|percentual|juros|resultado de)\b/.test(n)) ferramentas.push("calculo.avaliar");
  if (/\b(arquivo|pasta|documento|planilha|ler o|abra o)\b/.test(n)) ferramentas.push("arquivos.ler");
  if (/\b(lembra|da ultima vez|como eu (?:gosto|prefiro)|o que eu disse|meu historico)\b/.test(n)) ferramentas.push("memoria.buscar");

  let c = 0.1;
  c += Math.min(0.25, texto.length / 900);
  c += Math.min(0.3, 0.12 * (objetivos.length - 1));
  if (multiEtapas) {
    c += 0.12;
    sinais.push("várias etapas");
  }
  if (RACIOCINIO.test(n)) {
    c += 0.14;
    sinais.push("pede raciocínio");
  }
  if (CODIGO.test(n)) {
    c += 0.1;
    sinais.push("código");
  }
  if (NUMERICO.test(n)) {
    c += 0.06;
    sinais.push("números");
  }
  if (ferramentas.length >= 2) {
    c += 0.1;
    sinais.push("várias ferramentas");
  }
  if (sensivel.length) {
    c += 0.08;
    sinais.push("sensível");
  }
  if (intencao === "conversa" && texto.length < 40) c -= 0.1;
  const complexidade = Math.round(Math.max(0, Math.min(1, c)) * 100) / 100;

  const modo = MODOS.find(([, re]) => re.test(n))?.[0] ?? "jarvis";
  const restricoes = extrairRestricoes(texto);
  const precisaPlano = complexidade >= 0.35 || multiEtapas || ferramentas.length > 0 || intencao === "acao_sensivel";
  return { texto, intencao, objetivos, restricoes, complexidade, sinais, ferramentas: [...new Set(ferramentas)], precisaFontes, sensivel, multiEtapas, precisaPlano, modo, urls };
}
