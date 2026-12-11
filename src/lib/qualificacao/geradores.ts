/**
 * Geradores de questões com gabarito CALCULADO (nunca digitado): cada rodada nasce de uma semente, então o gabarito não fica
 * guardado em lugar nenhum e não pode vazar para o treino. Três conjuntos com espaços de sementes separados:
 * treino (ajustar prompts e rotas), avaliação (a nota que conta) e regressão (rodar antes de mudar algo, para não piorar).
 */
export type ConjuntoQ = "treino" | "avaliacao" | "regressao";
export type QGerada = { id: string; area: string; texto: string; confere: (resposta: string) => boolean };

const BASE: Record<ConjuntoQ, number> = { treino: 1_000_000, avaliacao: 2_000_000, regressao: 3_000_000 };

/** PRNG determinístico (mulberry32). */
export function prng(semente: number) {
  let a = semente >>> 0;
  const prox = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(prox() * (max - min + 1));
  const item = <T,>(l: readonly T[]) => l[int(0, l.length - 1)];
  return { prox, int, item };
}
type R = ReturnType<typeof prng>;

const numeros = (s: string) => (s.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".").match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
/** Aceita se o ÚLTIMO número da resposta bate (a resposta vem na linha RESPOSTA:, e o último número evita pegar contas intermediárias). */
const igual = (esp: number, tol = 1e-6) => (v: string) => {
  const n = numeros(v);
  return n.length > 0 && Math.abs(n[n.length - 1] - esp) <= tol;
};
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const fat = (n: number): number => (n <= 1 ? 1 : n * fat(n - 1));
const powmod = (b: number, e: number, m: number) => {
  let r = 1;
  let x = b % m;
  for (let i = 0; i < e; i++) r = (r * x) % m;
  return r;
};
const PALAVRAS = ["arara", "banana", "mississippi", "paralelepipedo", "anticonstitucionalmente", "refrigerador", "terremoto", "sobrenatural", "abracadabra", "estrategia"];

type Familia = { area: string; nome: string; gerar: (r: R) => { texto: string; confere: (v: string) => boolean } };
export const FAMILIAS: Familia[] = [
  { area: "aritmética", nome: "expr", gerar: (r) => { const a = r.int(12, 99), b = r.int(3, 19), c = r.int(4, 29); return { texto: `Calcule ${a} + ${b} × ${c}.`, confere: igual(a + b * c) }; } },
  { area: "aritmética", nome: "percent", gerar: (r) => { const p = r.item([5, 12, 15, 18, 25, 35, 60]), n = r.item([80, 120, 240, 360, 500, 840]); return { texto: `Quanto é ${p}% de ${n}?`, confere: igual((p * n) / 100) }; } },
  { area: "aritmética", nome: "aumento", gerar: (r) => { const n = r.item([100, 200, 400, 500]), a = r.item([10, 20, 25, 50]), d = r.item([10, 20, 25]); return { texto: `Um produto de R$ ${n} sobe ${a}% e depois cai ${d}%. Qual é o preço final, em reais?`, confere: igual(n * (1 + a / 100) * (1 - d / 100), 0.01) }; } },
  { area: "teoria dos números", nome: "mdc", gerar: (r) => { const g = r.int(3, 15), a = g * r.int(2, 12), b = g * r.int(13, 25); return { texto: `Qual é o MDC de ${a} e ${b}?`, confere: igual(gcd(a, b)) }; } },
  { area: "teoria dos números", nome: "mmc", gerar: (r) => { const a = r.int(4, 18), b = r.int(5, 20); return { texto: `Qual é o MMC de ${a} e ${b}?`, confere: igual((a * b) / gcd(a, b)) }; } },
  { area: "teoria dos números", nome: "modpot", gerar: (r) => { const b = r.int(2, 12), e = r.int(5, 40), m = r.item([7, 11, 13, 17]); return { texto: `Qual é o resto da divisão de ${b}^${e} por ${m}?`, confere: igual(powmod(b, e, m)) }; } },
  { area: "combinatória", nome: "comb", gerar: (r) => { const n = r.int(6, 12), k = r.int(2, 4); return { texto: `De quantas maneiras se escolhem ${k} pessoas de um grupo de ${n}, sem importar a ordem?`, confere: igual(fat(n) / (fat(k) * fat(n - k))) }; } },
  { area: "combinatória", nome: "perm", gerar: (r) => { const n = r.int(4, 8); return { texto: `Quantas filas diferentes podem ser formadas com ${n} pessoas distintas?`, confere: igual(fat(n)) }; } },
  { area: "combinatória", nome: "diag", gerar: (r) => { const n = r.int(6, 20); return { texto: `Quantas diagonais tem um polígono convexo de ${n} lados?`, confere: igual((n * (n - 3)) / 2) }; } },
  { area: "álgebra", nome: "linear", gerar: (r) => { const x = r.int(-9, 15), a = r.int(2, 9), b = r.int(-20, 20); return { texto: `Resolva ${a}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${a * x + b}. Quanto vale x?`, confere: igual(x) }; } },
  { area: "álgebra", nome: "pa", gerar: (r) => { const a1 = r.int(-5, 20), d = r.int(2, 9), n = r.int(8, 30); return { texto: `Numa progressão aritmética, o primeiro termo é ${a1} e a razão é ${d}. Qual é o termo de posição ${n}?`, confere: igual(a1 + (n - 1) * d) }; } },
  { area: "álgebra", nome: "pasoma", gerar: (r) => { const a1 = r.int(1, 9), d = r.int(1, 6), n = r.int(10, 40); return { texto: `Qual é a soma dos ${n} primeiros termos da progressão aritmética de primeiro termo ${a1} e razão ${d}?`, confere: igual((n * (2 * a1 + (n - 1) * d)) / 2) }; } },
  { area: "álgebra", nome: "juros", gerar: (r) => { const c = r.item([1000, 2000, 5000]), i = r.item([5, 8, 10, 12]), t = r.int(2, 4); return { texto: `R$ ${c} rendem ${i}% ao ano a juros compostos. Qual é o montante, em reais, após ${t} anos? Arredonde para o centavo.`, confere: igual(c * (1 + i / 100) ** t, 0.011) }; } },
  { area: "cálculo", nome: "deriv", gerar: (r) => { const a = r.int(1, 6), b = r.int(-9, 9), c = r.int(-3, 4); return { texto: `Dada f(x) = ${a}x³ ${b < 0 ? "−" : "+"} ${Math.abs(b)}x, calcule f'(${c}).`, confere: igual(3 * a * c * c + b) }; } },
  { area: "cálculo", nome: "integ", gerar: (r) => { const a = r.int(1, 6), n = r.int(1, 3), L = r.int(1, 4); return { texto: `Calcule a integral definida de 0 a ${L} de ${a * (n + 1)}x^${n} dx.`, confere: igual(a * L ** (n + 1)) }; } },
  { area: "álgebra linear", nome: "det", gerar: (r) => { const [a, b, c, d] = [r.int(-5, 9), r.int(-5, 9), r.int(-5, 9), r.int(-5, 9)]; return { texto: `Qual é o determinante da matriz [[${a}, ${b}], [${c}, ${d}]]?`, confere: igual(a * d - b * c) }; } },
  { area: "física", nome: "vm", gerar: (r) => { const v = r.int(4, 30), t = r.int(2, 9); return { texto: `Um carro percorre ${v * t} km em ${t} horas a velocidade constante. Qual é a velocidade, em km/h?`, confere: igual(v) }; } },
  { area: "física", nome: "queda", gerar: (r) => { const t = r.int(2, 8); return { texto: `Um corpo cai do repouso, sem resistência do ar, com g = 10 m/s². Quantos metros percorre em ${t} s?`, confere: igual(5 * t * t) }; } },
  { area: "computação", nome: "binario", gerar: (r) => { const n = r.int(20, 250); return { texto: `Escreva ${n} em binário.`, confere: (v) => v.replace(/[^01]/g, "") === n.toString(2) && /[01]{4,}/.test(v.replace(/\s/g, "")) }; } },
  { area: "computação", nome: "bits", gerar: (r) => { const n = r.int(30, 5000); return { texto: `Quantos bits são necessários, no mínimo, para representar ${n} valores distintos?`, confere: igual(Math.ceil(Math.log2(n))) }; } },
  { area: "lógica", nome: "letras", gerar: (r) => { const p = r.item(PALAVRAS); const l = r.item([...new Set(p)]); return { texto: `Quantas vezes a letra "${l}" aparece na palavra "${p}"?`, confere: igual([...p].filter((x) => x === l).length) }; } },
  { area: "estatística", nome: "mediana", gerar: (r) => { const n = r.item([5, 7, 9]); const l = Array.from({ length: n }, () => r.int(1, 99)); const s = [...l].sort((a, b) => a - b); return { texto: `Qual é a mediana de ${l.join(", ")}?`, confere: igual(s[(n - 1) / 2]) }; } },
  { area: "estatística", nome: "media", gerar: (r) => { const l = Array.from({ length: 5 }, () => r.int(2, 30)); const m = l.reduce((a, b) => a + b, 0); return { texto: `Qual é a média aritmética de ${l.join(", ")}? (Use ponto ou vírgula para decimais.)`, confere: igual(m / 5, 0.011) }; } },
];

/** Uma rodada de `n` questões do conjunto, reproduzível pela semente (rodada 1, 2, 3...). */
export function gerarRodada(conjunto: ConjuntoQ, rodada: number, n = 200): QGerada[] {
  const out: QGerada[] = [];
  for (let i = 0; i < n; i++) {
    const r = prng(BASE[conjunto] + rodada * 10_000 + i);
    const f = FAMILIAS[i % FAMILIAS.length];
    const q = f.gerar(r);
    out.push({ id: `${conjunto[0]}${rodada}-${i}-${f.nome}`, area: f.area, texto: q.texto, confere: q.confere });
  }
  return out;
}
