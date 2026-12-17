/**
 * Atlas 3D: modelos científicos com geometria baseada em dados reais (comprimentos de ligação em ångströms,
 * ângulos, períodos orbitais). Portado do laboratório do repositório "Maximus" do mesmo autor, aqui como
 * dados puros (sem three.js), para poder testar a matemática. Cores das moléculas no padrão CPK.
 */
export type V3 = [number, number, number];
export type Elemento = "H" | "C" | "N" | "O";
export const ELEMENTOS: Record<Elemento, { nome: string; cor: string; raio: number }> = {
  H: { nome: "Hidrogênio", cor: "#f4f5f7", raio: 0.31 },
  C: { nome: "Carbono", cor: "#4a4d55", raio: 0.76 },
  N: { nome: "Nitrogênio", cor: "#3f6fd8", raio: 0.71 },
  O: { nome: "Oxigênio", cor: "#d84a3f", raio: 0.66 },
};

export type Atomo = { el: Elemento; p: V3 };
export type Ligacao = { a: number; b: number; ordem: 1 | 2 | 3 };
export type Planeta = { nome: string; periodo: number; cor: string; tamanho: number };

export type Corpo =
  | { tipo: "molecula"; atomos: Atomo[]; ligacoes: Ligacao[] }
  | { tipo: "dna"; fita1: V3[]; fita2: V3[]; pares: string[] }
  | { tipo: "solar"; planetas: Planeta[] }
  | { tipo: "platao" }
  | { tipo: "superficie" };

export type ModeloAtlas = {
  id: string;
  titulo: string;
  area: "Química" | "Biologia" | "Física" | "Matemática";
  fatos: string[];
  pergunta: string;
  /** distância "natural" do modelo (usada para ajustar a escala na cena) */
  dist: number;
  corpo: Corpo;
};

const rad = (d: number) => (d * Math.PI) / 180;
const mol = (atomos: Atomo[], ligacoes: Ligacao[]): Corpo => ({ tipo: "molecula", atomos, ligacoes });

function agua(): Corpo {
  const d = 0.958;
  const h = rad(104.5) / 2;
  return mol(
    [
      { el: "O", p: [0, 0, 0] },
      { el: "H", p: [d * Math.sin(h), -d * Math.cos(h), 0] },
      { el: "H", p: [-d * Math.sin(h), -d * Math.cos(h), 0] },
    ],
    [{ a: 0, b: 1, ordem: 1 }, { a: 0, b: 2, ordem: 1 }],
  );
}
function co2(): Corpo {
  return mol(
    [{ el: "O", p: [-1.16, 0, 0] }, { el: "C", p: [0, 0, 0] }, { el: "O", p: [1.16, 0, 0] }],
    [{ a: 1, b: 0, ordem: 2 }, { a: 1, b: 2, ordem: 2 }],
  );
}
function metano(): Corpo {
  const k = 1.087 / Math.sqrt(3);
  const hs: V3[] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]].map(([x, y, z]) => [x * k, y * k, z * k] as V3);
  return mol([{ el: "C", p: [0, 0, 0] }, ...hs.map((p) => ({ el: "H" as const, p }))], hs.map((_, i) => ({ a: 0, b: i + 1, ordem: 1 as const })));
}
function amonia(): Corpo {
  const d = 1.012;
  const cosA = Math.cos(rad(106.7));
  const cosT = Math.sqrt((cosA + 0.5) / 1.5);
  const sinT = Math.sqrt(1 - cosT * cosT);
  const N: V3 = [0, 0.3, 0];
  const hs: V3[] = [0, 1, 2].map((i) => {
    const a = (i * 2 * Math.PI) / 3;
    return [N[0] + d * sinT * Math.cos(a), N[1] - d * cosT, N[2] + d * sinT * Math.sin(a)] as V3;
  });
  return mol([{ el: "N", p: N }, ...hs.map((p) => ({ el: "H" as const, p }))], hs.map((_, i) => ({ a: 0, b: i + 1, ordem: 1 as const })));
}
function benzeno(): Corpo {
  const rC = 1.39;
  const rH = 1.39 + 1.09;
  const atomos: Atomo[] = [];
  const ligacoes: Ligacao[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    atomos.push({ el: "C", p: [rC * Math.cos(a), rC * Math.sin(a), 0] });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    atomos.push({ el: "H", p: [rH * Math.cos(a), rH * Math.sin(a), 0] });
    ligacoes.push({ a: i, b: 6 + i, ordem: 1 });
  }
  for (let i = 0; i < 6; i++) ligacoes.push({ a: i, b: (i + 1) % 6, ordem: i % 2 ? 1 : 2 });
  return mol(atomos, ligacoes);
}
function etileno(): Corpo {
  // C=C 1,339 Å, C–H 1,087 Å, H–C–H 117,4° (plano), logo H–C=C = (360° − 117,4°)/2 = 121,3°
  const dCC = 1.339, dCH = 1.087;
  const x = dCC / 2;
  const th = rad((360 - 117.4) / 2);
  const dx = -Math.cos(th) * dCH, dy = Math.sin(th) * dCH;
  return mol(
    [{ el: "C", p: [-x, 0, 0] }, { el: "C", p: [x, 0, 0] }, { el: "H", p: [x + dx, dy, 0] }, { el: "H", p: [x + dx, -dy, 0] }, { el: "H", p: [-x - dx, dy, 0] }, { el: "H", p: [-x - dx, -dy, 0] }],
    [{ a: 0, b: 1, ordem: 2 }, { a: 1, b: 2, ordem: 1 }, { a: 1, b: 3, ordem: 1 }, { a: 0, b: 4, ordem: 1 }, { a: 0, b: 5, ordem: 1 }],
  );
}
function acetileno(): Corpo {
  // C≡C 1,203 Å, C–H 1,063 Å, linear
  const x = 1.203 / 2, h = x + 1.063;
  return mol(
    [{ el: "C", p: [-x, 0, 0] }, { el: "C", p: [x, 0, 0] }, { el: "H", p: [-h, 0, 0] }, { el: "H", p: [h, 0, 0] }],
    [{ a: 0, b: 1, ordem: 3 }, { a: 0, b: 2, ordem: 1 }, { a: 1, b: 3, ordem: 1 }],
  );
}
function dna(): Corpo {
  const R = 10, rise = 3.4, porVolta = 10.5, n = 24, desloc = rad(144);
  const fita = (fase: number): V3[] =>
    Array.from({ length: n }, (_, i) => {
      const a = (i / porVolta) * Math.PI * 2 + fase;
      return [R * Math.cos(a), i * rise - (n * rise) / 2, R * Math.sin(a)] as V3;
    });
  const pares = Array.from({ length: n }, (_, i) => ["AT", "GC", "TA", "CG"][(i * 7) % 4]);
  return { tipo: "dna", fita1: fita(0), fita2: fita(desloc), pares };
}

export const PLANETAS: Planeta[] = [
  { nome: "Mercúrio", periodo: 0.24, cor: "#9a9a9a", tamanho: 0.18 },
  { nome: "Vênus", periodo: 0.615, cor: "#d9b77a", tamanho: 0.3 },
  { nome: "Terra", periodo: 1, cor: "#4f86c6", tamanho: 0.32 },
  { nome: "Marte", periodo: 1.88, cor: "#c1543a", tamanho: 0.24 },
  { nome: "Júpiter", periodo: 11.86, cor: "#d2a679", tamanho: 0.8 },
  { nome: "Saturno", periodo: 29.46, cor: "#e3c98f", tamanho: 0.7 },
  { nome: "Urano", periodo: 84.01, cor: "#8fd3d9", tamanho: 0.5 },
  { nome: "Netuno", periodo: 164.8, cor: "#4a6fd1", tamanho: 0.48 },
];

export const ATLAS: ModeloAtlas[] = [
  { id: "agua", titulo: "Água (H₂O)", area: "Química", dist: 3, corpo: agua(),
    fatos: ["Ligação O–H: 0,958 Å", "Ângulo H–O–H: 104,5°", "Geometria angular: dois pares de elétrons livres no oxigênio empurram as ligações.", "Molécula polar, por isso dissolve sais e forma pontes de hidrogênio."],
    pergunta: "Explique a geometria da molécula de água (ângulo de 104,5°) e por que ela é polar." },
  { id: "co2", titulo: "Dióxido de carbono (CO₂)", area: "Química", dist: 3, corpo: co2(),
    fatos: ["Ligações C=O duplas: 1,16 Å", "Ângulo O=C=O: 180° (linear)", "As ligações são polares, mas os dipolos se anulam: a molécula é apolar."],
    pergunta: "Por que o CO₂ é linear e apolar mesmo tendo ligações polares?" },
  { id: "metano", titulo: "Metano (CH₄)", area: "Química", dist: 3, corpo: metano(),
    fatos: ["Ligação C–H: 1,087 Å", "Ângulo H–C–H: 109,5° (tetraédrico)", "Hibridização sp³ do carbono.", "Principal componente do gás natural."],
    pergunta: "Explique a hibridização sp³ e a geometria tetraédrica do metano." },
  { id: "amonia", titulo: "Amônia (NH₃)", area: "Química", dist: 3.2, corpo: amonia(),
    fatos: ["Ligação N–H: 1,012 Å", "Ângulo H–N–H: 106,7°", "Geometria piramidal: o par de elétrons livre do nitrogênio fica no topo.", "Base usada na produção de fertilizantes."],
    pergunta: "Por que a amônia é piramidal com ângulo de 106,7° e não 109,5°?" },
  { id: "benzeno", titulo: "Benzeno (C₆H₆)", area: "Química", dist: 5, corpo: benzeno(),
    fatos: ["Ligações C–C: 1,39 Å, todas iguais (ressonância)", "Ligação C–H: 1,09 Å", "Anel plano hexagonal, ângulos de 120°.", "As ligações alternadas mostradas são uma das estruturas de ressonância."],
    pergunta: "Explique a ressonância do benzeno e por que todas as ligações C–C têm o mesmo comprimento." },
  { id: "etileno", titulo: "Etileno (C₂H₄)", area: "Química", dist: 4, corpo: etileno(),
    fatos: ["Ligação C=C: 1,339 Å", "Ligação C–H: 1,087 Å", "Ângulo H–C–H: 117,4° (molécula plana)", "Hibridização sp² nos dois carbonos; a ligação π impede a rotação em torno da C=C."],
    pergunta: "Explique a hibridização sp² do etileno e por que a molécula é plana." },
  { id: "acetileno", titulo: "Acetileno (C₂H₂)", area: "Química", dist: 4, corpo: acetileno(),
    fatos: ["Ligação C≡C: 1,203 Å", "Ligação C–H: 1,063 Å", "Molécula linear (180°), hibridização sp.", "Uma ligação σ e duas π na tripla."],
    pergunta: "Por que o acetileno é linear e qual a diferença entre ligações σ e π na tripla?" },
  { id: "dna", titulo: "DNA (dupla hélice B)", area: "Biologia", dist: 60, corpo: dna(),
    fatos: ["Modelo esquemático, não atômico.", "Diâmetro: cerca de 20 Å", "Subida por par de bases: 3,4 Å", "Cerca de 10,5 pares de bases por volta (≈ 35,7 Å)", "Pares: A–T (2 pontes de hidrogênio) e G–C (3 pontes)."],
    pergunta: "Explique a estrutura da dupla hélice do DNA: pares de bases, sulcos maior e menor e por que A pareia com T." },
  { id: "solar", titulo: "Sistema Solar", area: "Física", dist: 26, corpo: { tipo: "solar", planetas: PLANETAS },
    fatos: ["Distâncias e tamanhos fora de escala (na escala real, os planetas seriam invisíveis).", "As velocidades orbitais respeitam a proporção real dos períodos (Terra = 1 ano).", "Mercúrio: 0,24 ano · Júpiter: 11,9 anos · Netuno: 164,8 anos."],
    pergunta: "Explique as leis de Kepler usando o Sistema Solar como exemplo." },
  { id: "platao", titulo: "Sólidos de Platão", area: "Matemática", dist: 9, corpo: { tipo: "platao" },
    fatos: ["Tetraedro: 4 vértices, 6 arestas, 4 faces", "Cubo: 8 V, 12 A, 6 F", "Octaedro: 6 V, 12 A, 8 F", "Dodecaedro: 20 V, 30 A, 12 F", "Icosaedro: 12 V, 30 A, 20 F", "Todos obedecem à relação de Euler: V − A + F = 2."],
    pergunta: "Por que existem exatamente cinco sólidos de Platão? Demonstre usando a relação de Euler." },
  { id: "superficie", titulo: "Superfície z = sen(x)·cos(y)", area: "Matemática", dist: 18, corpo: { tipo: "superficie" },
    fatos: ["Domínio: x e y de −2π a 2π.", "Máximos (z = 1) onde sen(x) = ±1 e cos(y) = ±1 com mesmo sinal.", "Pontos de sela onde as duas derivadas parciais se anulam e a curvatura muda de sinal."],
    pergunta: "Encontre e classifique os pontos críticos de f(x, y) = sen(x)·cos(y)." },
];
export const ATLAS_MAP = Object.fromEntries(ATLAS.map((m) => [m.id, m])) as Record<string, ModeloAtlas>;

export const dist3 = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Ângulo (graus) no vértice b entre as ligações b→a e b→c. */
export function angulo(a: V3, b: V3, c: V3) {
  const u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const v = [c[0] - b[0], c[1] - b[1], c[2] - b[2]];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  return (Math.acos(dot / (Math.hypot(...u) * Math.hypot(...v))) * 180) / Math.PI;
}
