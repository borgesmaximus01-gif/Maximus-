import { describe, expect, it } from "vitest";
import { ATLAS, ATLAS_MAP, PLANETAS, angulo, dist3, type Corpo } from "@/lib/atlas";

const mol = (id: string) => {
  const c = ATLAS_MAP[id].corpo as Extract<Corpo, { tipo: "molecula" }>;
  return c;
};
const perto = (a: number, b: number, tol = 0.02) => expect(Math.abs(a - b)).toBeLessThan(tol);

describe("Atlas 3D: a geometria bate com os valores que o painel afirma", () => {
  it("água: O–H 0,958 Å e H–O–H 104,5°", () => {
    const { atomos } = mol("agua");
    perto(dist3(atomos[0].p, atomos[1].p), 0.958, 0.001);
    perto(angulo(atomos[1].p, atomos[0].p, atomos[2].p), 104.5, 0.05);
  });
  it("CO₂: C=O 1,16 Å e linear (180°)", () => {
    const { atomos } = mol("co2");
    perto(dist3(atomos[0].p, atomos[1].p), 1.16, 0.001);
    perto(angulo(atomos[0].p, atomos[1].p, atomos[2].p), 180, 0.01);
  });
  it("metano: C–H 1,087 Å e todos os H–C–H a 109,5°", () => {
    const { atomos } = mol("metano");
    for (let i = 1; i < 5; i++) {
      perto(dist3(atomos[0].p, atomos[i].p), 1.087, 0.001);
      for (let j = i + 1; j < 5; j++) perto(angulo(atomos[i].p, atomos[0].p, atomos[j].p), 109.47, 0.1);
    }
  });
  it("amônia: N–H 1,012 Å e H–N–H 106,7°", () => {
    const { atomos } = mol("amonia");
    for (let i = 1; i < 4; i++) perto(dist3(atomos[0].p, atomos[i].p), 1.012, 0.001);
    perto(angulo(atomos[1].p, atomos[0].p, atomos[2].p), 106.7, 0.1);
  });
  it("benzeno: anel com C–C 1,39 Å, C–H 1,09 Å e ângulos de 120°", () => {
    const { atomos, ligacoes } = mol("benzeno");
    expect(atomos.filter((a) => a.el === "C")).toHaveLength(6);
    expect(atomos.filter((a) => a.el === "H")).toHaveLength(6);
    for (const l of ligacoes) {
      const d = dist3(atomos[l.a].p, atomos[l.b].p);
      perto(d, atomos[l.a].el === "C" && atomos[l.b].el === "C" ? 1.39 : 1.09, 0.001);
    }
    perto(angulo(atomos[5].p, atomos[0].p, atomos[1].p), 120, 0.1);
  });
  it("toda ligação aponta para átomos que existem", () => {
    for (const m of ATLAS) {
      if (m.corpo.tipo !== "molecula") continue;
      for (const l of m.corpo.ligacoes) {
        expect(m.corpo.atomos[l.a]).toBeDefined();
        expect(m.corpo.atomos[l.b]).toBeDefined();
        expect(l.a).not.toBe(l.b);
      }
    }
  });
  it("DNA: 24 pares, subida de 3,4 Å, raio de 10 Å e A–T / G–C", () => {
    const c = ATLAS_MAP.dna.corpo as Extract<Corpo, { tipo: "dna" }>;
    expect(c.pares).toHaveLength(24);
    for (const p of c.pares) expect(["AT", "TA", "GC", "CG"]).toContain(p);
    perto(c.fita1[1][1] - c.fita1[0][1], 3.4, 1e-9);
    perto(Math.hypot(c.fita1[3][0], c.fita1[3][2]), 10, 1e-9);
    perto(Math.hypot(c.fita2[3][0], c.fita2[3][2]), 10, 1e-9);
  });
  it("Sistema Solar: períodos reais em ordem crescente (Terra = 1 ano)", () => {
    expect(PLANETAS).toHaveLength(8);
    expect(PLANETAS.find((p) => p.nome === "Terra")!.periodo).toBe(1);
    for (let i = 1; i < PLANETAS.length; i++) expect(PLANETAS[i].periodo).toBeGreaterThan(PLANETAS[i - 1].periodo);
  });
  it("cada modelo tem título, fatos e pergunta; ids únicos", () => {
    expect(new Set(ATLAS.map((m) => m.id)).size).toBe(ATLAS.length);
    for (const m of ATLAS) {
      expect(m.fatos.length).toBeGreaterThanOrEqual(3);
      expect(m.pergunta.length).toBeGreaterThan(20);
      expect(m.dist).toBeGreaterThan(0);
    }
    expect(ATLAS.length).toBeGreaterThanOrEqual(9);
  });

  it("valência: a soma das ordens de ligação de cada átomo bate com H=1, O=2, N=3, C=4 (consistência química de todas as moléculas)", () => {
    const val = { H: 1, O: 2, N: 3, C: 4 } as const;
    for (const m of ATLAS) {
      if (m.corpo.tipo !== "molecula") continue;
      const soma = m.corpo.atomos.map(() => 0);
      for (const l of m.corpo.ligacoes) { soma[l.a] += l.ordem; soma[l.b] += l.ordem; }
      m.corpo.atomos.forEach((a, i) => {
        // CO₂ e benzeno (ressonância) também fecham: C=4 em ambos
        expect(soma[i], `${m.id} átomo ${i} (${a.el})`).toBe(val[a.el]);
      });
    }
  });
  it("etileno: plano, C=C 1,339 Å, H–C–H 117,4° e H–C=C 121,3°; acetileno linear com C≡C 1,203 Å", () => {
    const e = ATLAS_MAP.etileno.corpo as Extract<Corpo, { tipo: "molecula" }>;
    const p = e.atomos.map((a) => a.p);
    expect(dist3(p[0], p[1])).toBeCloseTo(1.339, 3);
    expect(dist3(p[1], p[2])).toBeCloseTo(1.087, 3);
    expect(angulo(p[2], p[1], p[3])).toBeCloseTo(117.4, 1);
    expect(angulo(p[0], p[1], p[2])).toBeCloseTo(121.3, 1);
    expect(p.every((q) => q[2] === 0)).toBe(true);
    const a = ATLAS_MAP.acetileno.corpo as Extract<Corpo, { tipo: "molecula" }>;
    const q = a.atomos.map((x) => x.p);
    expect(dist3(q[0], q[1])).toBeCloseTo(1.203, 3);
    expect(angulo(q[2], q[0], q[1])).toBeCloseTo(180, 5);
  });
  it("sólidos de Platão: os V, A e F anunciados nos fatos obedecem a V − A + F = 2 (conferido a partir do texto)", () => {
    const fatos = ATLAS_MAP.platao.fatos.filter((f) => /\d+ (V|vértices)/.test(f));
    expect(fatos.length).toBe(5);
    for (const f of fatos) {
      const [V, A, F] = [/(\d+) (?:vértices|V)/, /(\d+) (?:arestas|A)/, /(\d+) (?:faces|F)/].map((re) => Number(re.exec(f)![1]));
      expect(V - A + F, f).toBe(2);
    }
  });
  it("Kepler: Terra 1 ano e a razão T²/a³ é constante com semieixos reais (UA)", () => {
    const a: Record<string, number> = { Mercúrio: 0.387, Vênus: 0.723, Terra: 1, Marte: 1.524, Júpiter: 5.203, Saturno: 9.537, Urano: 19.19, Netuno: 30.07 };
    for (const p of PLANETAS) expect(p.periodo ** 2 / a[p.nome] ** 3, p.nome).toBeCloseTo(1, 1);
  });
});
