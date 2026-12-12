import type { Profundidade } from "./tipos";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Ações que não se desfazem ou que mexem em dados. */
const DESTRUTIVO = /\b(apag\w*|delet\w*|exclu\w*|remov\w*|drop\w*|trunc\w*|format\w*|zer(?:e|ar)\b|recri\w*|sobrescrev\w*|limp(?:e|ar)\b)/;
/** Ações que saem do Maximus e chegam a outras pessoas ou serviços, ou gastam dinheiro. */
const EXTERNO = /\b(envi(?:e|ar|o)\b|public(?:ar|e)\b|post(?:ar|e)\b|dispar\w*|mande|mandar|pag(?:ar|ue)\b|compr(?:ar|e)\b|transfir\w*|assin(?:e|ar)\b|contrat(?:e|ar)\b)/;
const ALVO_EXTERNO = /\b(e-?mails?|mensagens?|whatsapp|clientes?|todos|contato|convite|pagamento|boleto|pix|post|rede social|instagram|youtube)\b/;
/** Segurança e acesso. */
const SEGURANCA = /\b(permiss\w*|senhas?|tokens?|credenciais|chaves? de api|firewall|criptograf\w*|acesso (?:da|do|de|a) |autoriza\w*)\b/;
const PRODUCAO = /\b(produ[cç][aã]o|deploy|implant\w+ em prod|banco de dados|dados de prod)\b/;
const COMPLEXO = /\b(refator\w*|migr\w*|implement\w*|arquitet\w*|projet(?:e|ar) |integr\w*|reescrev\w*|otimiz\w*|automatiz\w*|planej\w*)\b/;
const MEDIO = /\b(compar\w*|calcul\w*|analis\w*|explic\w*|diferen\w*|avali\w*|estim\w*|resolva|prove|demonstr\w*)\b/;

/**
 * Quanto o Max deve pensar antes de agir, pela dificuldade e pelo RISCO do pedido (e não só pelo tamanho do texto):
 *  0 responde direto · 1 confere o resultado · 2 faz plano e pede verificação independente · 3 plano, revisor independente e confirmação do dono.
 * Heurística de palavras: é um ponto de partida barato e explicável, não um julgamento perfeito; no risco alto erra para o lado de perguntar.
 */
export function profundidade(pedido: string): Profundidade {
  const t = norm(pedido);
  const motivos: string[] = [];
  const destrutivo = DESTRUTIVO.test(t) && (PRODUCAO.test(t) || /\b(tudo|todos|todas|dados|banco|pasta|repositorio|conta)\b/.test(t));
  const externo = EXTERNO.test(t) && ALVO_EXTERNO.test(t);
  const seguranca = SEGURANCA.test(t) && /\b(alter\w*|mud(?:e|ar)|troque|trocar|remov\w*|libere|liberar|conced\w*|revog\w*|desativ\w*|desabilit\w*|defin\w*)\b/.test(t);
  if (destrutivo) motivos.push("pode apagar ou recriar dados");
  if (externo) motivos.push("age fora do Maximus (mensagem, publicação ou pagamento)");
  if (seguranca) motivos.push("muda acesso ou segurança");
  if (destrutivo || externo || seguranca) return { nivel: 3, verificarPremissas: true, revisorIndependente: true, pedirConfirmacao: true, motivos };

  const complexo = COMPLEXO.test(t) || t.length > 280 || (t.match(/\b(e depois|depois|em seguida|alem disso|primeiro|por fim)\b/g) ?? []).length >= 2;
  if (complexo) return { nivel: 2, verificarPremissas: true, revisorIndependente: true, pedirConfirmacao: false, motivos: ["tarefa em várias etapas ou que muda código existente"] };
  if (MEDIO.test(t) || t.length > 140) return { nivel: 1, verificarPremissas: false, revisorIndependente: false, pedirConfirmacao: false, motivos: ["pede cálculo, comparação ou análise: conferir o resultado"] };
  return { nivel: 0, verificarPremissas: false, revisorIndependente: false, pedirConfirmacao: false, motivos: ["pergunta direta"] };
}

/**
 * Pré-voo metacognitivo: o texto que vai no prompt de sistema conforme a profundidade. No nível 0 não vai nada (não gasta tokens).
 * O modelo escreve estas respostas para si mesmo antes de agir; nada aqui prova que ele as seguiu: quem prova é a verificação do resultado.
 */
export function preVoo(p: Profundidade): string {
  if (p.nivel === 0) return "";
  const base = ["Antes de responder, pense em silêncio sobre: (1) quais premissas do pedido você precisa verificar e quais informações faltam; (2) a estratégia com maior chance de dar certo e como COMPROVAR o resultado; (3) se uma tentativa falhar, descubra a causa antes de repetir, e não repita a mesma estratégia sem mudar uma condição relevante."];
  if (p.nivel >= 2) base.push("Se o pedido for ambíguo em algo que muda o resultado, pergunte antes. Liste, em uma linha cada, as alternativas que considerou e a consequência de cada uma. Termine dizendo o que foi VERIFICADO e o que ficou só suposto.");
  if (p.pedirConfirmacao) base.push("ATENÇÃO: esta ação é de risco (apaga dados, age fora do Maximus ou muda acessos). Não execute: descreva exatamente o que faria, o que pode dar errado e como desfazer, e peça a confirmação do dono.");
  return base.join("\n");
}
