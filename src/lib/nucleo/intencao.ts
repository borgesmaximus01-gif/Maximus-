import { POR_ID } from "./agentes";

/**
 * Leitura local da intenção: quem provavelmente cuida do pedido, se ele é indireto e quão complexo é.
 * É uma heurística barata que decide se vale gastar o planejamento por modelo; o entendimento de verdade
 * (pedidos indiretos, ambíguos, de várias áreas) é feito pelo planejador de modelo no orquestrador.
 * Aqui não há "compreensão": há regras claras e testáveis.
 */
export type Complexidade = "simples" | "media" | "complexa" | "critica";
export type Intencao = { dominios: string[]; complexidade: Complexidade; indireta: boolean; entregaveis: number; motivo: string };

const LEXICO: { agente: string; re: RegExp }[] = [
  { agente: "rocky", re: /\b(trein|academia|muscula|emagre|dieta|corrid|exerc[ií]c|fisic)/i },
  { agente: "concordia", re: /\b(agenda|rotina|cronograma|hor[aá]rio|semana|calend[aá]rio|lembrete|prazo)/i },
  { agente: "aurelio", re: /\b(estud|prova|concurso|curr[ií]culo|faculdade|vestibular|aprender)/i },
  { agente: "constantino", re: /\b(ensin|explique|aula|entender|como funciona)/i },
  { agente: "maestro", re: /\b(c[oó]digo|program|bug|api|fun[cç][aã]o|script|typescript|python|deploy|teste automatizado)/i },
  { agente: "tita", re: /\b(servidor|nuvem|cloudflare|vercel|banco de dados|infra|escala|lat[eê]ncia)/i },
  { agente: "sentinela", re: /\b(seguran[cç]a|senha|vazamento|privacidade|hack|golpe|criptograf)/i },
  { agente: "magno", re: /\b(empresa|neg[oó]cio|faturamento|lucro|margem|fluxo de caixa|investidor)/i },
  { agente: "apogeu", re: /\b(mercado|concorr|posicionamento|nicho|pre[cç]o|precifica)/i },
  { agente: "royal", re: /\b(marketing|instagram|youtube|tiktok|conte[uú]do|post|seo|an[uú]ncio)/i },
  { agente: "courage", re: /\b(vend[ae]|funil|obje[cç][aã]o|proposta comercial|fechar cliente)/i },
  { agente: "spartacus", re: /\b(prospec|leads?|cliente ideal|abordagem)/i },
  { agente: "colosso", re: /\b(e-?book|curso|produto digital|template|lan[cç]amento)/i },
  { agente: "brasao", re: /\b(logo|marca|identidade visual|paleta|design|3d)/i },
  { agente: "solis", re: /\b(v[ií]deo|roteiro|[aá]udio|podcast|imagem)/i },
  { agente: "elo", re: /\b(e-?mail|mensagem|responder|redija|carta|texto formal)/i },
  { agente: "yasaf", re: /\b(pesquisa cient|artigo|estudo cient|evid[eê]ncia|paper)/i },
  { agente: "knight", re: /\b(verdade|fato|fonte|confirm|fake|mito)/i },
  { agente: "invictus", re: /\b(decid|estrat[eé]g|dilema|escolher entre|vale a pena|devo )/i },
  { agente: "prime", re: /\b(plano de a[cç][aã]o|execu[cç][aã]o|organizar o projeto|etapas|checklist)/i },
  { agente: "virtus", re: /\b(minha vida|organizar|pessoal|rotina di[aá]ria|estou sobrecarregad)/i },
];

/** Frases sem verbo de comando: o desejo está implícito ("tô sem dinheiro", "não consigo dormir"). */
const IMPLICITA = /\b(t[oô] |estou |n[aã]o (consigo|aguento|sei|tenho)|sem (dinheiro|tempo|energia|grana)|preciso de ajuda|me sinto|tenho medo|estou preocupad|queria |gostaria )/i;
const COMANDO = /^(crie|monte|fa[cç]a|escreva|calcule|explique|liste|compare|analise|plane[je]|gere|resuma|ensine|me d[eê])/i;
const CONECTIVOS = /\b(e tamb[eé]m|al[eé]m disso|depois|em seguida|ao mesmo tempo|e ainda|junto com|primeiro|por fim)\b/gi;
const ENTREGAVEL = /\b(plano|relat[oó]rio|roteiro|planilha|cronograma|an[aá]lise|proposta|estrat[eé]gia|checklist|e-?book|apresenta[cç][aã]o|c[oó]digo)\b/gi;
const CRITICO = /\b(decis[aã]o importante|contrato|jur[ií]dic|imposto|investir|empr[eé]stimo|saude|sa[uú]de|diagn[oó]stic|dose|medicamento|demiss|processo judicial)/i;

export function analisarIntencao(texto: string): Intencao {
  const t = texto.trim();
  const dominios: string[] = [];
  for (const { agente, re } of LEXICO) if (re.test(t) && POR_ID[agente] && !dominios.includes(agente)) dominios.push(agente);
  const indireta = IMPLICITA.test(t) && !COMANDO.test(t);
  const conect = (t.match(CONECTIVOS) ?? []).length;
  const entregaveis = new Set((t.match(ENTREGAVEL) ?? []).map((x) => x.toLowerCase())).size;
  const perguntas = (t.match(/\?/g) ?? []).length;

  let pontos = 0;
  if (t.length >= 80) pontos += 1;
  if (t.length >= 220) pontos += 1;
  if (t.length >= 600) pontos += 1;
  pontos += Math.min(2, Math.max(0, dominios.length - 1));
  pontos += Math.min(2, conect);
  pontos += Math.min(2, Math.max(0, entregaveis - 1));
  if (perguntas >= 3) pontos += 1;
  if (indireta && t.length >= 40) pontos += 1;
  const critica = CRITICO.test(t);
  const complexidade: Complexidade = critica && pontos >= 2 ? "critica" : pontos >= 4 ? "complexa" : pontos >= 2 ? "media" : "simples";
  const motivo = `${t.length} caracteres, ${dominios.length} área(s) (${dominios.slice(0, 4).join(", ") || "nenhuma"}), ${conect} conectivo(s), ${entregaveis} entregável(is)${indireta ? ", pedido indireto" : ""}${critica ? ", tema sensível" : ""}`;
  return { dominios, complexidade, indireta, entregaveis, motivo };
}

export const ordem: Complexidade[] = ["simples", "media", "complexa", "critica"];
export const pelomenos = (c: Complexidade, min: Complexidade) => ordem.indexOf(c) >= ordem.indexOf(min);
