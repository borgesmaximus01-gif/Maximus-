import { describe, expect, it } from "vitest";
import { aulaDeJson } from "@/lib/aulaLivre";
import { mensagensDaFabrica } from "@/lib/fabrica/ia";
import { pareceFormula } from "@/components/SalaDeAula";

const longo = "Agora que vimos a definição, vamos deduzir o resultado. ".repeat(14);
const passo = (n: number) => ({ titulo: `Passo ${n}`, fala: longo, quadro: ["a", "b", "c", "d", "e", "f"].map((x) => `Ponto ${x} com mais de dez caracteres`), pergunta: { texto: "Qual é a certa?", opcoes: ["a", "b", "c"], certa: n % 3, porque: "Porque a deduzida mostra isso." } });

describe("aula de nível superior", () => {
  it("aceita aulas longas: 9 passos, fala extensa e 6 itens no quadro", () => {
    const c = aulaDeJson(JSON.stringify({ titulo: "Limites", resumo: "r", passos: Array.from({ length: 9 }, (_, i) => passo(i + 1)) }), "limites");
    expect(c?.passos.length).toBe(9);
    expect(c!.minutos).toBeGreaterThanOrEqual(5);
  });
  it("o pedido ao professor pede nível universitário, passos e rigor, e leva o texto inteiro do aluno", () => {
    const m = JSON.stringify(mensagensDaFabrica("aulaviva", { tema: "limites e continuidade, cálculo I, nível USP" }));
    expect(m).toMatch(/universit/i);
    expect(m).toContain("cálculo I, nível USP");
    expect(m).toMatch(/exemplo resolvido/);
  });
  it("reconhece fórmulas para a lousa e não confunde com frases", () => {
    expect(pareceFormula("F = m·a")).toBe(true);
    expect(pareceFormula("∫ x dx = x²/2 + C")).toBe(true);
    expect(pareceFormula("A memória esquece mais rápido logo depois de aprender")).toBe(false);
  });
});
