import { describe, expect, it } from "vitest";
import { CURSOS, CURSO_MAP, buscarCurso, falasDoPasso, linhaDoQuadro, paraVoz } from "../src/lib/aula";
import { blocos, cursoDeAula, interpretarPedido, lerGuardada, passosDaResolucao } from "../src/lib/aulaIA";
import type { AulaVerificada } from "../src/lib/aulaUni";
import { frases } from "../src/components/Aula";

describe("aulas de graduação", () => {
  const uni = CURSOS.filter((c) => c.nivel === "graduacao");
  it("há nove aulas universitárias, com ids únicos", () => {
    expect(uni.map((c) => c.id).sort()).toEqual(["algebra-linear", "algoritmos", "biologia", "calculo", "discreta", "mecanica", "microeconomia", "probabilidade", "quimica"]);
    expect(new Set(CURSOS.map((c) => c.id)).size).toBe(CURSOS.length);
  });
  it("todo passo tem explicação, quadro, exemplo resolvido e pergunta coerente", () => {
    for (const c of uni)
      for (const p of c.passos) {
        expect(falasDoPasso(p).length, `${c.id}/${p.titulo}`).toBeGreaterThanOrEqual(3);
        expect(p.quadro.length).toBeGreaterThanOrEqual(3);
        expect(p.quadro.some((l) => linhaDoQuadro(l).formula), `${c.id}/${p.titulo} sem fórmula`).toBe(true);
        expect(p.exemplo?.resolucao.length ?? 0).toBeGreaterThanOrEqual(3);
        expect(p.pergunta!.certa).toBeGreaterThanOrEqual(0);
        expect(p.pergunta!.certa).toBeLessThan(p.pergunta!.opcoes.length);
        expect(new Set(p.pergunta!.opcoes).size).toBe(p.pergunta!.opcoes.length);
      }
  });
  it("o gabarito não é sempre a mesma posição", () => {
    const pos = uni.flatMap((c) => c.passos.map((p) => p.pergunta!.certa));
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
  it("entende tema, disciplina, nível, duração e foco", () => {
    const p = interpretarPedido("Quero aprender integrais por partes, nível faculdade USP, 45 minutos, com bastante exercício");
    expect(p.tema.toLowerCase()).toContain("integrais por partes");
    expect(p.disciplina).toBe("Matemática");
    expect(p.nivel).toBe("graduação (início)");
    expect(p.minutos).toBe(45);
    expect(p.foco).toMatch(/prática/);
  });
  it("detecta nível, disciplina e limita a duração", () => {
    const p = interpretarPedido("teoria de grupos, mestrado, 5 horas");
    expect(p.nivel).toBe("pós-graduação");
    expect(p.minutos).toBe(90);
    expect(interpretarPedido("estequiometria avançada").disciplina).toBe("Química");
    expect(interpretarPedido("oferta e demanda").disciplina).toBe("Economia e finanças");
    expect(interpretarPedido("xyz qualquer coisa").disciplina).toBe("Outra");
  });
});

describe("aula da IA vira curso tocável", () => {
  const aula: AulaVerificada = {
    titulo: "Derivadas",
    disciplina: "Matemática",
    nivel: "graduação (início)",
    objetivos: ["Entender a derivada", "Aplicar regras"],
    prerequisitos: [],
    secoes: [1, 2, 3].map((n) => ({ titulo: `Parte ${n}`, fala: "Primeira frase da fala. Segunda frase da fala. Terceira frase. Quarta frase da fala. Quinta frase.", quadro: ["$f'(x)$", "linha 2"], exemplo: { enunciado: "Derive $x^2$.", resolucao: "Use a regra da potência.\nResultado: $2x$." } })),
    exercicios: [1, 2, 3, 4].map((n) => ({ enunciado: `Exercício ${n}`, opcoes: ["a", "b", "c", "d"], certa: n % 4, resolucao: "Resolução.", verificado: n !== 2 })),
    erros_comuns: ["Esquecer a cadeia"],
    leituras: [],
    sintese: "Resumo final.",
    relatorio: { gerados: 4, confirmados: 3, descartados: 0, naoConferidos: 1 },
  };
  it("seções viram passos; exercícios viram perguntas e a sobra vira prática; há fechamento", () => {
    const c = cursoDeAula(aula, 40);
    expect(c.geradoPorIA).toBe(true);
    expect(c.passos).toHaveLength(3 + 1 + 1);
    expect(c.passos[0].pergunta?.texto).toBe("Exercício 1");
    expect(c.passos[3].titulo).toMatch(/Prática/);
    expect(c.passos[4].pergunta).toBeUndefined();
    expect(c.passos[0].exemplo?.resolucao).toHaveLength(2);
    expect(c.passos[0].explicacao?.length).toBeGreaterThanOrEqual(1);
    expect(c.passos[1].pergunta?.verificado).toBe(false);
  });
  it("relê o que foi guardado revalidando o formato", () => {
    const g = lerGuardada(JSON.parse(JSON.stringify(aula)));
    expect(g?.exercicios.map((e) => e.verificado)).toEqual([true, false, true, true]);
    expect(lerGuardada({ titulo: "x" })).toBeNull();
    expect(lerGuardada(null)).toBeNull();
  });
  it("blocos e passos da resolução", () => {
    expect(blocos("A. B. C. D. E.", 2)).toHaveLength(3);
    expect(passosDaResolucao("1. um\n2. dois")).toEqual(["um", "dois"]);
    expect(passosDaResolucao("Primeiro faça isto. Depois aquilo.")).toHaveLength(2);
  });
});
