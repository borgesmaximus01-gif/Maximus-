import { describe, expect, it } from "vitest";
import { CURSOS, CURSO_MAP, buscarCurso, falasDoPasso, linhaDoQuadro, paraVoz } from "../src/lib/aula";
import { interpretarPedido, lerCursoJson, mensagensDaAula } from "../src/lib/aulaIA";
import { frases } from "../src/components/Aula";

describe("aulas de graduação", () => {
  const uni = CURSOS.filter((c) => c.nivel === "graduacao");
  it("há cinco aulas universitárias, com ids únicos", () => {
    expect(uni.map((c) => c.id).sort()).toEqual(["algebra-linear", "algoritmos", "calculo", "mecanica", "probabilidade"]);
    expect(new Set(CURSOS.map((c) => c.id)).size).toBe(CURSOS.length);
  });
  it("todo passo tem explicação, quadro, exemplo resolvido e pergunta coerente", () => {
    for (const c of uni)
      for (const p of c.passos) {
        expect(falasDoPasso(p).length, `${c.id}/${p.titulo}`).toBeGreaterThanOrEqual(3);
        expect(p.quadro.length).toBeGreaterThanOrEqual(3);
        expect(p.quadro.some((l) => linhaDoQuadro(l).formula), `${c.id}/${p.titulo} sem fórmula`).toBe(true);
        expect(p.exemplo?.resolucao.length ?? 0).toBeGreaterThanOrEqual(3);
        expect(p.pergunta.certa).toBeGreaterThanOrEqual(0);
        expect(p.pergunta.certa).toBeLessThan(p.pergunta.opcoes.length);
        expect(new Set(p.pergunta.opcoes).size).toBe(p.pergunta.opcoes.length);
      }
  });
  it("o gabarito não é sempre a mesma posição", () => {
    const pos = uni.flatMap((c) => c.passos.map((p) => p.pergunta.certa));
    expect(new Set(pos).size).toBeGreaterThan(1);
  });
  it("conta de conferência: contas do exemplo de Bayes e do dado", () => {
    const pPos = 0.9 * 0.01 + 0.05 * 0.99;
    expect(0.009 / pPos).toBeCloseTo(0.1538, 3);
    expect(91 / 6 - 3.5 ** 2).toBeCloseTo(35 / 12, 10);
    expect(Math.acos(4 / (3 * Math.sqrt(5))) * (180 / Math.PI)).toBeCloseTo(53.4, 1);
  });
  it("busca encontra a aula certa", () => {
    expect(buscarCurso("quero aprender cálculo de limites")?.id).toBe("calculo");
    expect(buscarCurso("autovalores e matrizes")?.id).toBe("algebra-linear");
    expect(CURSO_MAP.calculo.professor).toBe("aurelio");
  });
});

describe("voz", () => {
  it("troca símbolos por palavras", () => {
    expect(paraVoz("x² + √4 → 2")).toBe("x ao quadrado + raiz de 4 tende a 2");
  });
  it("quebra falas longas em frases curtas sem perder texto", () => {
    const t = "Primeira frase. Segunda frase, com vírgula. " + "palavra ".repeat(60) + "fim.";
    const f = frases(t, 120);
    expect(f.every((x) => x.length <= 125)).toBe(true);
    expect(f.join(" ").replace(/\s+/g, " ")).toContain("Segunda frase");
  });
});

describe("pedido de aula", () => {
  it("entende tema, nível, duração e foco", () => {
    const p = interpretarPedido("Quero aprender integrais por partes, nível faculdade USP, 45 minutos, com bastante exercício");
    expect(p.tema.toLowerCase()).toContain("integrais por partes");
    expect(p.nivel).toBe("graduacao");
    expect(p.minutos).toBe(45);
    expect(p.foco).toMatch(/prática/);
  });
  it("detecta outros níveis e limita a duração", () => {
    expect(interpretarPedido("me ensina fotossíntese para o enem").nivel).toBe("medio");
    expect(interpretarPedido("estatística do zero").nivel).toBe("basico");
    expect(interpretarPedido("teoria de grupos, mestrado, 5 horas").nivel).toBe("pos");
    expect(interpretarPedido("teoria de grupos, mestrado, 5 horas").minutos).toBe(90);
  });
  it("o prompt carrega tema, nível e formato", () => {
    const m = mensagensDaAula(interpretarPedido("cálculo de limites"));
    expect(m[1].content).toContain("cálculo de limites");
    expect(m[0].content).toMatch(/SOMENTE/);
  });
});

describe("leitura da aula devolvida pela IA", () => {
  const p = interpretarPedido("derivadas");
  const bom = { titulo: "Derivadas", resumo: "r", passos: [1, 2].map((n) => ({ titulo: `P${n}`, fala: "Abertura da aula.", quadro: ["ƒ f′(x)"], pergunta: { texto: "Quanto é 2+2?", opcoes: ["3", "4"], certa: 1, porque: "Porque sim." } })) };
  it("aceita JSON válido, mesmo com texto em volta", () => {
    const c = lerCursoJson("Aqui está:\n```json\n" + JSON.stringify(bom) + "\n```", p);
    expect(c?.geradoPorIA).toBe(true);
    expect(c?.passos).toHaveLength(2);
    expect(c?.id.startsWith("ia-")).toBe(true);
  });
  it("rejeita lixo, gabarito fora das opções e aulas curtas demais", () => {
    expect(lerCursoJson("não é json", p)).toBeNull();
    expect(lerCursoJson("{ quebrado", p)).toBeNull();
    const ruim = structuredClone(bom);
    ruim.passos[0].pergunta.certa = 5;
    expect(lerCursoJson(JSON.stringify(ruim), p)).toBeNull();
    expect(lerCursoJson(JSON.stringify({ ...bom, passos: [bom.passos[0]] }), p)).toBeNull();
  });
});
