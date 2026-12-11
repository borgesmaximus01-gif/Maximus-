import { z } from "./zod";

/**
 * Treino adaptativo e revisão espaçada.
 *
 * Os exercícios são gerados POR CÓDIGO a partir de parâmetros sorteados, e a resposta certa é calculada pela mesma conta
 * (não escrita à mão nem pedida a um modelo), então o gabarito nunca está errado. A dificuldade sobe e desce conforme os
 * acertos (escada: 2 acertos seguidos sobem, 1 erro desce) e cada tópico tem um agendamento SM-2 de revisão.
 */

export type Questao = { enunciado: string; opcoes: string[]; certa: number; resolucao: string };
export type Rng = () => number;
export type Topico = { id: string; disciplina: string; titulo: string; gerar: (nivel: 1 | 2 | 3, r: Rng) => Questao };

/** Gerador pseudoaleatório com semente (mulberry32): mesma semente, mesma questão. */
export function criarRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const int = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1));
const pick = <T,>(r: Rng, l: T[]): T => l[Math.floor(r() * l.length)];
const mdc = (a: number, b: number): number => (b ? mdc(b, a % b) : Math.abs(a));
const fr = (n: number, d: number) => {
  const g = mdc(n, d) || 1;
  return d / g === 1 ? `${n / g}` : `${n / g}/${d / g}`;
};
/** Número em português: vírgula decimal, sem zeros inúteis. */
export const fmt = (x: number, casas = 2) => String(Number(x.toFixed(casas))).replace(".", ",");
const fat = (n: number): number => (n <= 1 ? 1 : n * fat(n - 1));
const comb = (n: number, k: number) => fat(n) / (fat(k) * fat(n - k));

/** Monta as 4 alternativas: a certa e 3 distratores únicos (os candidatos são erros típicos; o resto é completado por proximidade). */
export function montar(r: Rng, enunciado: string, certa: string, candidatos: string[], resolucao: string, completar?: (k: number) => string): Questao {
  const outros: string[] = [];
  for (const c of candidatos) if (c !== certa && !outros.includes(c)) outros.push(c);
  let k = 1;
  while (outros.length < 3 && completar && k < 40) {
    const c = completar(k++);
    if (c !== certa && !outros.includes(c)) outros.push(c);
  }
  const opcoes = outros.slice(0, 3);
  const pos = Math.floor(r() * 4);
  opcoes.splice(pos, 0, certa);
  return { enunciado, opcoes, certa: pos, resolucao };
}
const numsProx = (v: number, casas = 0) => (k: number) => fmt(v + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (casas ? 10 ** -casas : 1), casas);

export const TOPICOS: Topico[] = [
  {
    id: "derivadas",
    disciplina: "Cálculo",
    titulo: "Derivadas",
    gerar(nivel, r) {
      if (nivel === 1) {
        const n = int(r, 2, 5), x0 = int(r, 1, 4), a = int(r, 1, 6);
        const v = a * n * x0 ** (n - 1);
        return montar(r, `Se f(x) = ${a === 1 ? "" : a}x^${n}, quanto vale f′(${x0})?`, `${v}`, [`${a * x0 ** n}`, `${a * n * x0 ** n}`, `${a * (n - 1) * x0 ** (n - 1)}`], `f′(x) = ${a * n}·x^${n - 1}. Em x = ${x0}: ${a * n} · ${x0 ** (n - 1)} = ${v}.`, numsProx(v));
      }
      if (nivel === 2) {
        const a = int(r, 1, 5), n = int(r, 2, 4), b = int(r, 2, 9), x0 = int(r, 1, 3);
        const v = a * n * x0 ** (n - 1) + b;
        return montar(r, `Se f(x) = ${a}x^${n} + ${b}x, quanto vale f′(${x0})?`, `${v}`, [`${a * n * x0 ** (n - 1)}`, `${a * x0 ** n + b * x0}`, `${a * n * x0 ** (n - 1) + b * x0}`], `f′(x) = ${a * n}x^${n - 1} + ${b}. Em x = ${x0}: ${a * n * x0 ** (n - 1)} + ${b} = ${v}.`, numsProx(v));
      }
      const a = int(r, 1, 4), b = int(r, 1, 5), n = int(r, 2, 4), x0 = int(r, 0, 2);
      const u = a * x0 + b, v = n * a * u ** (n - 1);
      return montar(r, `Pela regra da cadeia, se f(x) = (${a}x + ${b})^${n}, quanto vale f′(${x0})?`, `${v}`, [`${n * u ** (n - 1)}`, `${n * a * u ** n}`, `${a * u ** (n - 1)}`], `f′(x) = ${n}·(${a}x + ${b})^${n - 1} · ${a}. Em x = ${x0}, a base vale ${u}: ${n} · ${u ** (n - 1)} · ${a} = ${v}.`, numsProx(v));
    },
  },
  {
    id: "matrizes",
    disciplina: "Álgebra Linear",
    titulo: "Determinantes e autovalores",
    gerar(nivel, r) {
      if (nivel === 1) {
        const a = int(r, 1, 7), b = int(r, 1, 7), c = int(r, 1, 7), d = int(r, 1, 7);
        const v = a * d - b * c;
        return montar(r, `Qual o determinante de [[${a}, ${b}], [${c}, ${d}]]?`, `${v}`, [`${a * d + b * c}`, `${a * b - c * d}`, `${b * c - a * d}`], `det = ad − bc = ${a}·${d} − ${b}·${c} = ${v}.`, numsProx(v));
      }
      if (nivel === 2) {
        const m = [[int(r, 1, 4), int(r, 0, 3), int(r, 0, 3)], [0, int(r, 1, 4), int(r, 0, 3)], [0, 0, int(r, 1, 4)]];
        const v = m[0][0] * m[1][1] * m[2][2];
        return montar(r, `Qual o determinante de [[${m[0].join(", ")}], [${m[1].join(", ")}], [${m[2].join(", ")}]]?`, `${v}`, [`${m[0][0] + m[1][1] + m[2][2]}`, `${v + m[0][1]}`, `${m[0][1] * m[1][2]}`], `A matriz é triangular superior: o determinante é o produto da diagonal, ${m[0][0]}·${m[1][1]}·${m[2][2]} = ${v}.`, numsProx(v));
      }
      const l1 = int(r, 1, 4), l2 = l1 + int(r, 1, 4), k = int(r, 1, 5);
      return montar(r, `Qual o maior autovalor de [[${l2}, ${k}], [0, ${l1}]]?`, `${l2}`, [`${l1}`, `${l1 + l2}`, `${l1 * l2}`], `A matriz é triangular: os autovalores são os da diagonal, ${l2} e ${l1}. O maior é ${l2}.`, numsProx(l2));
    },
  },
  {
    id: "probabilidade",
    disciplina: "Probabilidade",
    titulo: "Probabilidade e Bayes",
    gerar(nivel, r) {
      if (nivel === 1) {
        const pa = int(r, 3, 6) * 10, pb = int(r, 2, 5) * 10, pi = int(r, 1, 2) * 10;
        const v = pa + pb - pi;
        return montar(r, `P(A) = ${pa}%, P(B) = ${pb}% e P(A ∩ B) = ${pi}%. Quanto vale P(A ∪ B)?`, `${v}%`, [`${pa + pb}%`, `${pa + pb + pi}%`, `${pa - pi}%`], `P(A ∪ B) = P(A) + P(B) − P(A ∩ B) = ${pa} + ${pb} − ${pi} = ${v}%.`, (k) => `${v + 5 * k}%`);
      }
      if (nivel === 2) {
        const R = int(r, 3, 7), B = int(r, 2, 6), T = R + B;
        const certa = fr(R * (R - 1), T * (T - 1));
        return montar(r, `Uma urna tem ${R} bolas vermelhas e ${B} azuis. Sem reposição, qual a probabilidade de sortear duas vermelhas?`, certa, [fr(R * R, T * T), fr(R, T), fr(R * (R - 1), T * T)], `P = (${R}/${T}) · (${R - 1}/${T - 1}) = ${R * (R - 1)}/${T * (T - 1)} = ${certa}.`, (k) => fr(R * (R - 1) + k, T * (T - 1)));
      }
      const prev = pick(r, [1, 2, 5]), sens = pick(r, [90, 95, 99]), fp = pick(r, [2, 5, 10]);
      const pd = prev / 100, ps = sens / 100, pf = fp / 100;
      const v = (ps * pd) / (ps * pd + pf * (1 - pd)) * 100;
      return montar(r, `Uma doença atinge ${prev}% da população. O exame acerta ${sens}% dos doentes e dá ${fp}% de falsos positivos. Dado um exame positivo, qual a probabilidade (aprox.) de estar doente?`, `${fmt(v, 1)}%`, [`${sens}%`, `${fmt(100 - fp, 1)}%`, `${fmt(ps * pd * 100, 1)}%`], `Bayes: P(D|+) = (${ps}·${pd}) / (${ps}·${pd} + ${pf}·${fmt(1 - pd, 2)}) ≈ ${fmt(v, 1)}%. A doença é rara: muitos positivos são falsos alarmes.`, (k) => `${fmt(v + 4 * k, 1)}%`);
    },
  },
  {
    id: "mecanica",
    disciplina: "Física",
    titulo: "Mecânica",
    gerar(nivel, r) {
      if (nivel === 1) {
        const v0 = int(r, 0, 10), a = int(r, 2, 6), t = int(r, 2, 8);
        const v = v0 + a * t;
        return montar(r, `Um corpo com v₀ = ${v0} m/s tem aceleração constante de ${a} m/s². Qual sua velocidade após ${t} s?`, `${v} m/s`, [`${v0 + a} m/s`, `${a * t} m/s`, `${v0 * t + a * t} m/s`], `v = v₀ + at = ${v0} + ${a}·${t} = ${v} m/s.`, (k) => `${v + 2 * k} m/s`);
      }
      if (nivel === 2) {
        const a = pick(r, [2, 4, 6]), t = int(r, 2, 8);
        const v = (a * t * t) / 2;
        return montar(r, `Um objeto parte do repouso com a = ${a} m/s². Que distância percorre em ${t} s?`, `${v} m`, [`${a * t * t} m`, `${a * t} m`, `${(a * t * t) / 4} m`], `Δs = ½at² = ½ · ${a} · ${t * t} = ${v} m.`, (k) => `${v + 3 * k} m`);
      }
      const m1 = int(r, 1, 4), m2 = int(r, 1, 4), vv = m2 + m1, v1 = vv * int(r, 1, 3);
      const vf = (m1 * v1) / (m1 + m2);
      return montar(r, `Um carrinho de ${m1} kg a ${v1} m/s bate em outro de ${m2} kg parado e eles seguem unidos. Qual a velocidade final?`, `${fmt(vf)} m/s`, [`${v1} m/s`, `${fmt(v1 / 2)} m/s`, `${fmt((m1 + m2) * v1)} m/s`], `Conservação do momento: ${m1}·${v1} = (${m1} + ${m2})·v → v = ${m1 * v1}/${m1 + m2} = ${fmt(vf)} m/s.`, (k) => `${fmt(vf + k)} m/s`);
    },
  },
  {
    id: "quimica",
    disciplina: "Química",
    titulo: "Estequiometria e pH",
    gerar(nivel, r) {
      if (nivel === 1) {
        const [nome, M] = pick(r, [["H₂O", 18], ["CO₂", 44], ["NaCl", 58.5], ["O₂", 32], ["CH₄", 16]] as [string, number][]);
        const n = pick(r, [2, 3, 4, 5]);
        const m = n * M;
        return montar(r, `Quantos mols há em ${fmt(m, 1)} g de ${nome}? (M = ${fmt(M, 1)} g/mol)`, `${n} mol`, [`${fmt(m * M, 0)} mol`, `${fmt(M / n, 1)} mol`, `${n + 1} mol`], `n = m/M = ${fmt(m, 1)}/${fmt(M, 1)} = ${n} mol.`, (k) => `${n + k + 1} mol`);
      }
      if (nivel === 2) {
        const e = int(r, 1, 6);
        const base = pick(r, [true, false]);
        const pH = base ? 14 - e : e;
        return montar(r, base ? `Qual o pH de uma solução de NaOH 1×10⁻${e} mol/L a 25 °C?` : `Qual o pH de uma solução de HCl 1×10⁻${e} mol/L?`, `${pH}`, [`${e}`, `${14 - pH}`, `${pH + 1}`], base ? `[OH⁻] = 10⁻${e} → pOH = ${e} → pH = 14 − ${e} = ${pH}.` : `[H⁺] = 10⁻${e} → pH = ${e}.`, numsProx(pH));
      }
      const nA = int(r, 2, 6), nB = int(r, 2, 9);
      const lim = Math.min(nA / 1, nB / 2);
      return montar(r, `Na reação A + 2B → C, misturam-se ${nA} mol de A e ${nB} mol de B. Quantos mols de C se formam no máximo?`, `${fmt(lim, 1)}`, [`${nA}`, `${fmt(nB, 1)}`, `${fmt(Math.max(nA, nB / 2), 1)}`], `Razões: A = ${nA}/1 = ${nA}; B = ${nB}/2 = ${fmt(nB / 2, 1)}. O menor (${fmt(lim, 1)}) é o limitante, e a proporção com C é 1:1, então se formam ${fmt(lim, 1)} mol.`, (k) => fmt(lim + k * 0.5, 1));
    },
  },
  {
    id: "microeconomia",
    disciplina: "Economia",
    titulo: "Oferta, demanda e monopólio",
    gerar(nivel, r) {
      if (nivel === 1) {
        const P = int(r, 5, 20), b = int(r, 1, 3), d = int(r, 1, 3), c = int(r, 5, 20);
        const a = c + (b + d) * P;
        return montar(r, `Qd = ${a} − ${b}P e Qs = ${c} + ${d}P. Qual o preço de equilíbrio?`, `${P}`, [`${P + 5}`, `${Math.max(1, P - 5)}`, `${Math.round((a - c) / 2)}`], `${a} − ${b}P = ${c} + ${d}P → ${a - c} = ${b + d}P → P = ${P}.`, numsProx(P));
      }
      if (nivel === 2) {
        const p0 = pick(r, [10, 20, 50]), pp = pick(r, [10, 20]), q0 = 100, pq = pick(r, [5, 10, 20, 30]);
        const E = -pq / pp;
        return montar(r, `O preço sobe ${pp}% e a quantidade demandada cai ${pq}%. Qual a elasticidade-preço da demanda?`, fmt(E, 2), [fmt(-E, 2), fmt(-pp / pq, 2), fmt(pq - pp, 2)], `E = %ΔQ / %ΔP = −${pq}/${pp} = ${fmt(E, 2)}. ${Math.abs(E) > 1 ? "Elástica (|E| > 1)." : Math.abs(E) < 1 ? "Inelástica (|E| < 1)." : "Elasticidade unitária."} (preço inicial ${p0}, quantidade ${q0}: não alteram a razão percentual)`, (k) => fmt(E - 0.25 * k, 2));
      }
      const A = pick(r, [100, 120, 80, 200]), c = pick(r, [20, 30, 40]);
      const Q = (A - c) / 2, P = A - Q;
      return montar(r, `Um monopolista enfrenta P = ${A} − Q, com custo marginal constante de ${c}. Qual a quantidade que maximiza o lucro?`, `${Q}`, [`${A - c}`, `${A / 2}`, `${Q + 10}`], `RT = (${A} − Q)Q → RMg = ${A} − 2Q. Com RMg = CMg: ${A} − 2Q = ${c} → Q = ${Q} (e P = ${P}).`, numsProx(Q));
    },
  },
  {
    id: "discreta",
    disciplina: "Discreta e Algoritmos",
    titulo: "Contagem e complexidade",
    gerar(nivel, r) {
      if (nivel === 1) {
        const n = int(r, 5, 10), k = int(r, 2, 3);
        const v = comb(n, k);
        return montar(r, `De quantas maneiras se escolhem ${k} pessoas entre ${n}, sem importar a ordem?`, `${v}`, [`${v * fat(k)}`, `${n * k}`, `${comb(n + 1, k)}`], `C(${n}, ${k}) = ${n}!/(${k}!·${n - k}!) = ${v}.`, numsProx(v));
      }
      if (nivel === 2) {
        const T = pick(r, [50, 60, 80]), A = int(r, 25, 40), B = int(r, 20, 35), AB = int(r, 5, 15);
        const v = T - (A + B - AB);
        return montar(r, `Em ${T} alunos, ${A} estudam inglês, ${B} espanhol e ${AB} ambos. Quantos não estudam nenhum?`, `${v}`, [`${T - A - B}`, `${T - (A + B + AB)}`, `${T - (A + B)}`], `União = ${A} + ${B} − ${AB} = ${A + B - AB}. Nenhum: ${T} − ${A + B - AB} = ${v}.`, numsProx(v));
      }
      const n = pick(r, [100, 1000, 5000, 100000]);
      const v = Math.ceil(Math.log2(n + 1));
      return montar(r, `Quantas comparações, no pior caso, faz a busca binária em ${n.toLocaleString("pt-BR")} elementos ordenados? (⌈log₂(n + 1)⌉)`, `${v}`, [`${n}`, `${Math.floor(Math.log2(n))}`, `${Math.ceil(n / 2)}`].map((x) => x), `Cada comparação descarta metade: ⌈log₂(${n} + 1)⌉ = ${v}.`, numsProx(v));
    },
  },
  {
    id: "genetica",
    disciplina: "Biologia",
    titulo: "Genética",
    gerar(nivel, r) {
      if (nivel === 1) {
        const c = pick(r, [["Aa × Aa", "aa", "1/4"], ["Aa × aa", "aa", "1/2"], ["Aa × Aa", "AA", "1/4"], ["Aa × Aa", "Aa", "1/2"]] as [string, string, string][]);
        return montar(r, `No cruzamento ${c[0]}, qual a probabilidade de um descendente ${c[1]}?`, c[2], ["1/4", "1/2", "3/4", "1/8", "0"], `Cada genitor produz gametas independentes; combinando-os, a fração ${c[1]} é ${c[2]}.`);
      }
      if (nivel === 2) {
        const e = pick(r, [["AaBb × AaBb", "A_B_", "9/16"], ["AaBb × AaBb", "aabb", "1/16"], ["AaBb × aabb", "aabb", "1/4"], ["AaBb × AaBb", "A_bb", "3/16"]] as [string, string, string][]);
        return montar(r, `No cruzamento ${e[0]}, qual a probabilidade de fenótipo/genótipo ${e[1]}?`, e[2], ["9/16", "3/16", "1/16", "1/4", "3/4"], `Genes independentes: multiplica-se a probabilidade de cada gene. O resultado é ${e[2]}.`);
      }
      const q2 = pick(r, [0.01, 0.04, 0.09, 0.16]), q = Math.sqrt(q2), p = 1 - q;
      const v = 2 * p * q;
      return montar(r, `Uma característica recessiva aparece em ${fmt(q2 * 100, 0)}% da população (equilíbrio de Hardy-Weinberg). Qual a frequência de portadores heterozigotos?`, fmt(v, 2), [fmt(q, 2), fmt(q2, 2), fmt(p * p, 2)], `q² = ${fmt(q2, 2)} → q = ${fmt(q, 1)}, p = ${fmt(p, 1)}. Portadores: 2pq = 2·${fmt(p, 1)}·${fmt(q, 1)} = ${fmt(v, 2)}.`, (k) => fmt(v + 0.05 * k, 2));
    },
  },
];
export const TOPICO_MAP: Record<string, Topico> = Object.fromEntries(TOPICOS.map((t) => [t.id, t]));

/** Aulas → tópicos de treino que elas ensinam (a conclusão da aula agenda a primeira revisão desses tópicos). */
export const TOPICOS_DA_AULA: Record<string, string[]> = {
  calculo: ["derivadas"],
  "algebra-linear": ["matrizes"],
  probabilidade: ["probabilidade"],
  mecanica: ["mecanica"],
  quimica: ["quimica"],
  microeconomia: ["microeconomia"],
  algoritmos: ["discreta"],
  discreta: ["discreta"],
  biologia: ["genetica"],
};

/* ------------------------------------------------------------------ estado, escada e SM-2 */
export type Estado = {
  nivel: 1 | 2 | 3;
  seguidos: number;
  total: number;
  certas: number;
  /** SM-2 */
  ef: number;
  rep: number;
  intervalo: number;
  /** data (AAAA-MM-DD) da próxima revisão; vazio = nunca estudado */
  proxima: string;
  ultima: string;
};
export const estadoNovo = (): Estado => ({ nivel: 1, seguidos: 0, total: 0, certas: 0, ef: 2.5, rep: 0, intervalo: 0, proxima: "", ultima: "" });

const EstadoZ = z.object({ nivel: z.union([z.literal(1), z.literal(2), z.literal(3)]), seguidos: z.number().int().min(0).max(1000), total: z.number().int().min(0).max(1e6), certas: z.number().int().min(0).max(1e6), ef: z.number().min(1.3).max(4), rep: z.number().int().min(0).max(1000), intervalo: z.number().min(0).max(3650), proxima: z.string().max(10), ultima: z.string().max(10) });
export const EstadosZ = z.record(z.string().max(30), EstadoZ);
export type Estados = Record<string, Estado>;

/** Escada de dificuldade: 2 acertos seguidos sobem um nível; um erro desce um. */
export function aposResposta(e: Estado, acertou: boolean): Estado {
  const n = { ...e, total: e.total + 1, certas: e.certas + (acertou ? 1 : 0) };
  if (acertou) {
    n.seguidos = e.seguidos + 1;
    if (n.seguidos >= 2 && e.nivel < 3) {
      n.nivel = (e.nivel + 1) as 1 | 2 | 3;
      n.seguidos = 0;
    }
  } else {
    n.seguidos = 0;
    if (e.nivel > 1) n.nivel = (e.nivel - 1) as 1 | 2 | 3;
  }
  return n;
}

export const somaDiasIso = (iso: string, d: number) => {
  const t = new Date(`${iso}T12:00:00Z`);
  t.setUTCDate(t.getUTCDate() + d);
  return t.toISOString().slice(0, 10);
};

/** SM-2 (SuperMemo): `q` de 0 a 5 (nota da sessão). Abaixo de 3 recomeça; senão o intervalo cresce por ef. */
export function agendarSm2(e: Estado, q: number, hoje: string): Estado {
  const qq = Math.max(0, Math.min(5, Math.round(q)));
  const n = { ...e, ultima: hoje };
  if (qq < 3) {
    n.rep = 0;
    n.intervalo = 1;
  } else {
    n.rep = e.rep + 1;
    n.intervalo = n.rep === 1 ? 1 : n.rep === 2 ? 6 : Math.round(e.intervalo * e.ef);
  }
  n.ef = Math.max(1.3, e.ef + 0.1 - (5 - qq) * (0.08 + (5 - qq) * 0.02));
  n.proxima = somaDiasIso(hoje, n.intervalo);
  return n;
}

/** Nota SM-2 de uma sessão a partir da fração de acertos. */
export const qualidadeDaSessao = (acertos: number, total: number) => (total ? Math.round((acertos / total) * 5) : 0);

/** Tópicos com revisão vencida (hoje ou antes), os mais atrasados primeiro. */
export function vencidos(es: Estados, hoje: string): string[] {
  return Object.entries(es)
    .filter(([id, e]) => TOPICO_MAP[id] && e.proxima && e.proxima <= hoje)
    .sort((a, b) => a[1].proxima.localeCompare(b[1].proxima))
    .map(([id]) => id);
}

/** O que treinar agora: revisão vencida; senão o tópico de menor taxa de acerto; senão um ainda não estudado. */
export function recomendar(es: Estados, hoje: string): string {
  const v = vencidos(es, hoje);
  if (v.length) return v[0];
  const feitos = TOPICOS.filter((t) => (es[t.id]?.total ?? 0) > 0);
  const novos = TOPICOS.filter((t) => !(es[t.id]?.total));
  if (novos.length && feitos.length >= 3) return novos[0].id;
  if (feitos.length) return [...feitos].sort((a, b) => es[a.id].certas / es[a.id].total - es[b.id].certas / es[b.id].total)[0].id;
  return TOPICOS[0].id;
}

/** Ao concluir uma aula, agenda a primeira revisão dos tópicos dela (amanhã se a nota foi boa, hoje se foi fraca). */
export function registrarAula(es: Estados, cursoId: string, nota: number, hoje: string): Estados {
  const out = { ...es };
  for (const id of TOPICOS_DA_AULA[cursoId] ?? []) {
    const e = out[id] ?? estadoNovo();
    out[id] = e.proxima && e.proxima < somaDiasIso(hoje, nota >= 60 ? 1 : 0) ? e : { ...e, proxima: somaDiasIso(hoje, nota >= 60 ? 1 : 0), intervalo: Math.max(e.intervalo, 1) };
  }
  return out;
}

export const LS_PRATICA = "maximus.pratica.v1";
export function lerEstados(): Estados {
  try {
    const r = EstadosZ.safeParse(JSON.parse(localStorage.getItem(LS_PRATICA) ?? "{}"));
    return r.success ? r.data : {};
  } catch {
    return {};
  }
}
export function salvarEstados(es: Estados) {
  try {
    localStorage.setItem(LS_PRATICA, JSON.stringify(es));
  } catch {
    /* sem espaço */
  }
}

/** Gera uma questão do tópico no nível pedido. Semente própria: cada chamada sorteia diferente quando `seed` varia. */
export function sortear(topico: string, nivel: 1 | 2 | 3, seed: number): Questao {
  const t = TOPICO_MAP[topico] ?? TOPICOS[0];
  return t.gerar(nivel, criarRng(seed));
}
