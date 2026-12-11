import { extrairResposta, pergunta, type Questao } from "./bateria";

/**
 * Bateria ampla: 36 questões de nível médio a universitário com resposta conferível por máquina, em 10 áreas.
 * Cada questão traz `certo` (uma resposta correta) e `errado` (a armadilha mais comum), e o teste da própria
 * bateria confere que `confere` aceita uma e recusa a outra. Serve para MEDIR um modelo ou o conselho de verdade
 * (script `npm run avaliar`), nunca para afirmar nota sem rodar: sem chave de IA, não há medição.
 */
export type QuestaoAmpla = Questao & { area: string; certo: string; errado: string };

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const num = (s: string) => {
  const m = s.replace(/\s/g, "").replace(/\.(?=\d{3}\b)/g, "").replace(",", ".").match(/-?\d+(\.\d+)?/);
  return m ? Number(m[0]) : NaN;
};
const igual = (v: string, n: number) => num(v) === n;
const q = (area: string, id: string, texto: string, certo: string, errado: string, confere: (v: string) => boolean): QuestaoAmpla => ({ area, id, texto, certo, errado, confere });

export const BATERIA_AMPLA: QuestaoAmpla[] = [
  q("cálculo", "deriv", "Qual é o valor da derivada de f(x) = x³ + 2x no ponto x = 2?", "14", "10", (v) => igual(v, 14)),
  q("cálculo", "integ", "Calcule a integral definida de 0 a 2 de 3x² dx.", "8", "12", (v) => igual(v, 8)),
  q("cálculo", "limite", "Qual é o limite de sen(x)/x quando x tende a 0?", "1", "0", (v) => igual(v, 1)),
  q("álgebra", "bhaskara", "Resolva x² − 5x + 6 = 0. Qual é a maior raiz?", "3", "2", (v) => igual(v, 3)),
  q("álgebra", "det", "Qual é o determinante da matriz [[2, 3], [1, 4]]?", "5", "11", (v) => igual(v, 5)),
  q("álgebra", "idades", "A idade do pai é o triplo da idade do filho. Daqui a 12 anos, será o dobro. Qual é a idade atual do filho?", "12", "6", (v) => igual(v, 12)),
  q("álgebra", "juros", "R$ 1.000 rendem 10% ao ano a juros compostos. Qual é o montante, em reais, após 2 anos?", "1210", "1200", (v) => igual(v, 1210)),
  q("álgebra", "preco", "Um produto de R$ 80 sobe 25% e depois cai 20%. Qual é o preço final, em reais?", "80", "84", (v) => igual(v, 80)),
  q("combinatória", "anagr", "Quantos anagramas distintos tem a palavra ARARA?", "10", "120", (v) => igual(v, 10)),
  q("combinatória", "subconj", "Quantos subconjuntos tem um conjunto de 6 elementos?", "64", "36", (v) => igual(v, 64)),
  q("combinatória", "diag", "Quantas diagonais tem um hexágono convexo?", "9", "6", (v) => igual(v, 9)),
  q("combinatória", "soma7", "Ao lançar dois dados honestos, qual é a probabilidade de a soma ser 7? Responda como fração irredutível.", "1/6", "1/7", (v) => /^\s*1\s*\/\s*6\s*$/.test(v)),
  q("teoria dos números", "mdc", "Qual é o MDC de 84 e 126?", "42", "21", (v) => igual(v, 42)),
  q("teoria dos números", "zeros", "Com quantos zeros termina o número 25! (fatorial de 25)?", "6", "5", (v) => igual(v, 6)),
  q("teoria dos números", "primo", "Qual é o menor número primo maior que 100?", "101", "103", (v) => igual(v, 101)),
  q("geometria", "pent", "Qual é a soma dos ângulos internos de um pentágono, em graus?", "540", "360", (v) => igual(v, 540)),
  q("geometria", "min", "Quantos minutos há em uma semana?", "10080", "1440", (v) => igual(v, 10080)),
  q("física", "queda", "Um objeto cai do repouso, sem resistência do ar, com g = 10 m/s². Qual é a sua velocidade, em m/s, após 3 s?", "30", "45", (v) => igual(v, 30)),
  q("física", "cinet", "Qual é a energia cinética, em joules, de um corpo de 2 kg a 3 m/s?", "9", "18", (v) => igual(v, 9)),
  q("física", "ohm", "Um resistor de 4 Ω é ligado a 12 V. Qual é a corrente, em ampères?", "3", "48", (v) => igual(v, 3)),
  q("química", "mol", "Quantos mols há em 36 g de água (H = 1, O = 16 g/mol)?", "2", "36", (v) => igual(v, 2)),
  q("química", "valencia", "Quantos elétrons de valência tem um átomo de cloro (Z = 17)?", "7", "17", (v) => igual(v, 7)),
  q("computação", "busca", "Qual é a complexidade de tempo, no pior caso, da busca binária em um vetor ordenado de n elementos?", "O(log n)", "O(n)", (v) => /log/.test(norm(v)) && !/n log|nlog|n\s*\*\s*log/.test(norm(v))),
  q("computação", "py1", "Em Python, qual é o valor de len([1, 2, 3][1:])?", "2", "3", (v) => igual(v, 2)),
  q("computação", "py2", "Em Python 3, qual é a saída de print(7 // 2 + 7 % 2)?", "4", "4.5", (v) => igual(v, 4) && !/[.,]\d/.test(v)),
  q("computação", "bits", "Quantos bits são necessários, no mínimo, para representar 100 estados distintos?", "7", "10", (v) => igual(v, 7)),
  q("computação", "sql", "Em SQL, qual cláusula filtra os grupos depois de um GROUP BY?", "HAVING", "WHERE", (v) => /having/.test(norm(v))),
  q("computação", "log2", "Quanto vale o logaritmo na base 2 de 1024?", "10", "32", (v) => igual(v, 10)),
  q("lógica", "silogismo", "Todo A é B e nenhum B é C. Algum A pode ser C? Responda sim ou não.", "não", "sim", (v) => /^nao\b/.test(norm(v))),
  q("lógica", "maq", "Se 3 operários constroem 3 muros em 3 dias, em quantos dias 9 operários constroem 9 muros?", "3", "9", (v) => igual(v, 3)),
  q("lógica", "lirios", "Num lago, a área de vitórias-régias dobra a cada dia e cobre o lago inteiro no dia 48. Em que dia cobria metade?", "47", "24", (v) => igual(v, 47)),
  q("humanidades", "const", "Em que ano foi promulgada a Constituição brasileira atualmente em vigor?", "1988", "1891", (v) => igual(v, 1988)),
  q("humanidades", "machado", "Quem escreveu o romance Dom Casmurro?", "Machado de Assis", "José de Alencar", (v) => /machado/.test(norm(v))),
  q("humanidades", "ww1", "Em que ano começou a Primeira Guerra Mundial?", "1914", "1939", (v) => igual(v, 1914)),
  q("humanidades", "ottawa", "Qual é a capital do Canadá?", "Ottawa", "Toronto", (v) => /ottawa/.test(norm(v))),
  q("humanidades", "iluminismo", "Quem escreveu O Contrato Social (1762)?", "Rousseau", "Locke", (v) => /rousseau/.test(norm(v))),
];

export const perguntaAmpla = (x: QuestaoAmpla) => pergunta(x);
export const conferirAmpla = (x: QuestaoAmpla, texto: string) => x.confere(extrairResposta(texto));

export type Placar = { rotulo: string; acertos: number; total: number; porArea: Record<string, { acertos: number; total: number }> };

/** Conta os acertos de um modelo a partir de { id -> texto da resposta }. Resposta ausente conta como erro. */
export function pontuar(rotulo: string, respostas: Record<string, string | undefined>): Placar {
  const p: Placar = { rotulo, acertos: 0, total: BATERIA_AMPLA.length, porArea: {} };
  for (const x of BATERIA_AMPLA) {
    const a = (p.porArea[x.area] ??= { acertos: 0, total: 0 });
    a.total++;
    const r = respostas[x.id];
    if (r !== undefined && conferirAmpla(x, r)) {
      a.acertos++;
      p.acertos++;
    }
  }
  return p;
}
