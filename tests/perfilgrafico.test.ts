import { describe, expect, it } from "vitest";
import { PERFIS, PERFIS_IDS, ehPerfil, sugerir } from "@/lib/perfilGrafico";

describe("perfis gráficos", () => {
  it("custo cresce do econômico ao cinematográfico", () => {
    const ps = PERFIS_IDS.map((i) => PERFIS[i]);
    for (let i = 1; i < ps.length; i++) {
      expect(ps[i].pixDpr).toBeGreaterThanOrEqual(ps[i - 1].pixDpr);
      expect(ps[i].msaa).toBeGreaterThanOrEqual(ps[i - 1].msaa);
      expect(ps[i].particulas).toBeGreaterThanOrEqual(ps[i - 1].particulas);
    }
  });
  it("sugestão conservadora", () => {
    expect(sugerir({ reduzirMovimento: true, memoriaGb: 16, nucleos: 16 })).toBe("economico");
    expect(sugerir({ memoriaGb: 2 })).toBe("economico");
    expect(sugerir({ largura: 390, memoriaGb: 4, nucleos: 6 })).toBe("economico");
    expect(sugerir({ memoriaGb: 8, nucleos: 8, largura: 1440 })).toBe("alto");
    expect(sugerir({})).toBe("equilibrado");
    for (const m of [2, 4, 8, 16]) expect(sugerir({ memoriaGb: m, nucleos: 16, largura: 1920 })).not.toBe("cinematografico");
  });
  it("valida id", () => {
    expect(ehPerfil("alto")).toBe(true);
    expect(ehPerfil("__proto__")).toBe(false);
  });
});
