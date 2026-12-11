/**
 * Bateria de testes do conselho: perguntas com resposta conferível por máquina, para comparar o juiz sozinho com o
 * conselho (e com o debate) usando as SUAS chaves. Nada aqui chama a rede: a tela é quem envia as perguntas.
 * Cada pergunta pede "RESPOSTA: <valor>" na última linha, e a conferência olha só esse valor.
 */
export type Questao = { id: string; texto: string; confere: (valor: string) => boolean };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const num = (s: string) => {
  const m = s.replace(/\./g, "").replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
};
const FORMATO = "\n\nPense com cuidado. Termine com uma última linha no formato exato: RESPOSTA: <valor curto>";

export const QUESTOES: Questao[] = [
  { id: "trem", texto: "Um trem sai às 14h10 e chega às 17h45 do mesmo dia. Quantos minutos dura a viagem?", confere: (v) => num(v) === 215 },
  { id: "maquinas", texto: "Se 5 máquinas fazem 5 peças em 5 minutos, quantos minutos 100 máquinas levam para fazer 100 peças?", confere: (v) => num(v) === 5 },
  { id: "taco", texto: "Um taco e uma bola custam R$ 1,10 juntos. O taco custa R$ 1,00 a mais que a bola. Quantos centavos custa a bola?", confere: (v) => num(v) === 5 },
  { id: "altura", texto: "Ana é mais alta que Bia. Bia é mais alta que Carla. Quem é a mais baixa das três?", confere: (v) => /carla/.test(norm(v)) },
  { id: "serie", texto: "Qual número vem depois na sequência 2, 6, 12, 20, 30?", confere: (v) => num(v) === 42 },
  { id: "bissexto", texto: "Quantos dias tem fevereiro do ano 2100?", confere: (v) => num(v) === 28 },
  { id: "capital", texto: "Qual é a capital da Austrália?", confere: (v) => /canberra/.test(norm(v)) },
  { id: "rs", texto: "Quantas vezes a letra r aparece na palavra “morrer”?", confere: (v) => num(v) === 3 },
];

export const pergunta = (q: Questao) => q.texto + FORMATO;

/** Valor da última linha "RESPOSTA: …" (ou o texto todo, se o modelo não seguiu o formato). */
export function extrairResposta(texto: string): string {
  const linhas = [...texto.matchAll(/RESPOSTA\s*:\s*(.+)/gi)];
  const v = linhas.length ? linhas[linhas.length - 1][1] : texto.trim().split(/\n/).pop() ?? "";
  return v.replace(/[*_`]/g, "").trim().slice(0, 120);
}
export const acertou = (q: Questao, texto: string) => q.confere(extrairResposta(texto));

export type Placar = { rotulo: string; acertos: number; total: number; semResposta: number; msMedio: number };

/** Chamadas aos provedores que a bateria vai gastar: cada pergunta, uma por modelo sozinho e (N+1, ou 2N+1 com debate) por conselho. */
export function custoEstimado(perguntas: number, membros: number, comDebate: boolean): number {
  const sozinho = 1;
  const conselho = membros > 1 ? membros + 1 + (comDebate ? membros : 0) : 1;
  return perguntas * (sozinho + conselho);
}
