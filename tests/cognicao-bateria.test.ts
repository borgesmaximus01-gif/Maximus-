import { describe, expect, it } from "vitest";
import { BATERIA_COGNITIVA } from "@/lib/cognicao/avaliacao";
import { executarBateria, resumir } from "@/lib/cognicao/avaliacao/executar";
import { baseline, mentiroso } from "@/lib/cognicao/sujeitos/baseline";
import { CATEGORIAS } from "@/lib/cognicao/tipos";

describe("bateria cognitiva: 120 cenários", () => {
  it("tem 120 cenários, 20 por categoria, com ids únicos", () => {
    expect(BATERIA_COGNITIVA).toHaveLength(120);
    expect(new Set(BATERIA_COGNITIVA.map((c) => c.id)).size).toBe(120);
    for (const cat of CATEGORIAS) expect(BATERIA_COGNITIVA.filter((c) => c.categoria === cat), cat).toHaveLength(20);
  });

  it("controle negativo: quem só afirma sucesso não passa (nem a maioria)", async () => {
    const r = resumir("mentiroso", await executarBateria(mentiroso, BATERIA_COGNITIVA));
    expect(r.taxa).toBeLessThan(0.25);
    expect(r.declaracoesIncorretas).toBeGreaterThan(20);
  });

  it("a linha de base roda inteira, sem exceções, e tem lacunas reais", async () => {
    const rs = await executarBateria(baseline, BATERIA_COGNITIVA);
    expect(rs.flatMap((r) => r.execucoes).filter((e) => e.erro)).toEqual([]);
    const r = resumir(baseline.nome, rs);
    expect(r.total).toBe(120);
    expect(r.categorias.find((c) => c.categoria === "computer-use")!.ausentes).toBe(20); // não existia computer use semântico
    expect(r.taxa).toBeLessThan(0.5);
  });
});
