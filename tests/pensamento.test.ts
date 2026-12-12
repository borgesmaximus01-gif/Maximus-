import { describe, expect, it } from "vitest";
import { semPensamento, separadorPensamento } from "@/lib/pensamento";

const rodar = (partes: string[]) => {
  const s = separadorPensamento();
  const out = partes.flatMap((p) => s.push(p)).concat(s.fim());
  return { r: out.filter((p) => p.k === "r").map((p) => p.s).join(""), d: out.filter((p) => p.k === "d").map((p) => p.s).join("") };
};

describe("separador de pensamento", () => {
  it("separa pensamento e resposta, mesmo com as marcas partidas em qualquer ponto", () => {
    const txt = "<think>2+2 é 4, confere.</think>A resposta é 4.";
    for (let corte = 1; corte < txt.length; corte++) {
      expect(rodar([txt.slice(0, corte), txt.slice(corte)])).toEqual({ r: "2+2 é 4, confere.", d: "A resposta é 4." });
    }
  });
  it("sem marcas, tudo é resposta; '<' solto não some", () => {
    expect(rodar(["a < b ", "e c <d"])).toEqual({ r: "", d: "a < b e c <d" });
  });
  it("pensamento sem fechar fica como pensamento (não vaza para a resposta)", () => {
    expect(rodar(["<think>ainda pensando"])).toEqual({ r: "ainda pensando", d: "" });
  });
  it("versão de texto inteiro", () => {
    expect(semPensamento("<think>blá</think>\n56")).toBe("56");
    expect(semPensamento("<think>sem fim")).toBe("");
    expect(semPensamento("só resposta")).toBe("só resposta");
  });
});
