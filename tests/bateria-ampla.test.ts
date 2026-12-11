import { describe, expect, it } from "vitest";
import { BATERIA_AMPLA, conferirAmpla, pontuar } from "@/lib/bateriaAmpla";

describe("bateria ampla (36 questões, 8 áreas)", () => {
  it("ids únicos e várias áreas", () => {
    expect(new Set(BATERIA_AMPLA.map((x) => x.id)).size).toBe(BATERIA_AMPLA.length);
    expect(new Set(BATERIA_AMPLA.map((x) => x.area)).size).toBeGreaterThanOrEqual(10);
    expect(BATERIA_AMPLA.length).toBeGreaterThanOrEqual(36);
  });
  it("a conferência aceita a resposta certa e recusa a armadilha, em cada questão", () => {
    for (const x of BATERIA_AMPLA) {
      expect(conferirAmpla(x, `passos...\nRESPOSTA: ${x.certo}`), `${x.id} certo`).toBe(true);
      expect(conferirAmpla(x, `passos...\nRESPOSTA: ${x.errado}`), `${x.id} errado`).toBe(false);
    }
  });
  it("pontua por área; resposta ausente conta como erro", () => {
    const todas = Object.fromEntries(BATERIA_AMPLA.map((x) => [x.id, `RESPOSTA: ${x.certo}`]));
    expect(pontuar("gabarito", todas).acertos).toBe(BATERIA_AMPLA.length);
    const metade = Object.fromEntries(BATERIA_AMPLA.slice(0, 18).map((x) => [x.id, `RESPOSTA: ${x.certo}`]));
    const p = pontuar("metade", metade);
    expect(p.acertos).toBe(18);
    expect(Object.values(p.porArea).reduce((s, a) => s + a.total, 0)).toBe(BATERIA_AMPLA.length);
  });
});
