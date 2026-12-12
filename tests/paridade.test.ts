import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOGO, resumo } from "@/lib/paridade/catalogo";

describe("catálogo de paridade", () => {
  it("ids únicos e cobre as três referências", () => {
    expect(new Set(CATALOGO.map((c) => c.id)).size).toBe(CATALOGO.length);
    expect(new Set(CATALOGO.map((c) => c.ref))).toEqual(new Set(["openjarvis", "claude", "jarvis-alfred"]));
  });
  it("todo arquivo citado existe", () => {
    for (const c of CATALOGO) for (const f of [...(c.codigo ?? []), ...(c.teste ?? [])]) expect(existsSync(f), `${c.id}: ${f}`).toBe(true);
  });
  it("homologada exige código e teste; ausente/inviável não afirmam código", () => {
    for (const c of CATALOGO) {
      if (c.situacao === "homologada") expect(c.codigo?.length && c.teste?.length, c.id).toBeTruthy();
      if (c.situacao === "parcial") expect(c.codigo?.length, c.id).toBeTruthy();
      if (c.situacao === "ausente" || c.situacao === "inviavel") expect(c.codigo, c.id).toBeUndefined();
    }
    expect(resumo().homologada).toBeGreaterThan(0);
  });
});
