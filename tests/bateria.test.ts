import { describe, expect, it } from "vitest";
import { QUESTOES, acertou, custoEstimado, extrairResposta, pergunta } from "@/lib/bateria";
import { think } from "@/lib/brain";

describe("bateria de testes do conselho", () => {
  it("as respostas certas passam e as erradas (inclusive as armadilhas clássicas) não", () => {
    const certo: Record<string, string> = { trem: "RESPOSTA: 215", maquinas: "RESPOSTA: 5 minutos", taco: "RESPOSTA: 5 centavos", altura: "RESPOSTA: Carla", serie: "RESPOSTA: 42", bissexto: "RESPOSTA: 28", capital: "RESPOSTA: **Canberra**", rs: "RESPOSTA: 3" };
    const armadilha: Record<string, string> = { trem: "RESPOSTA: 3h35", maquinas: "RESPOSTA: 100", taco: "RESPOSTA: 10", altura: "RESPOSTA: Bia", serie: "RESPOSTA: 40", bissexto: "RESPOSTA: 29", capital: "RESPOSTA: Sydney", rs: "RESPOSTA: 2" };
    for (const q of QUESTOES) {
      expect(acertou(q, `contas...\n${certo[q.id]}`), q.id).toBe(true);
      expect(acertou(q, `contas...\n${armadilha[q.id]}`), q.id).toBe(false);
    }
  });
  it("lê o último RESPOSTA, números com vírgula e cai no fim do texto se não houver formato", () => {
    expect(extrairResposta("RESPOSTA: 1\nrevendo...\nResposta: 215")).toBe("215");
    expect(extrairResposta("a resposta é\nCanberra")).toBe("Canberra");
    expect(acertou(QUESTOES[0], "RESPOSTA: 215,0")).toBe(true);
  });
  it("as perguntas passam pelo filtro local sem virar crise, injeção ou conta exata (vão de fato ao modelo)", () => {
    for (const q of QUESTOES) {
      const l = think({ mode: "jarvis", messages: [{ role: "user", content: pergunta(q) }] });
      expect(l.flag, q.id).toBeUndefined();
      expect(l.exato, q.id).toBeFalsy();
    }
  });
  it("custo estimado cresce com o debate", () => {
    expect(custoEstimado(8, 1, false)).toBe(16);
    expect(custoEstimado(8, 4, false)).toBe(8 * (1 + 5));
    expect(custoEstimado(8, 4, true)).toBe(8 * (1 + 9));
  });
});
