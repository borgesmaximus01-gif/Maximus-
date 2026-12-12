import { describe, expect, it } from "vitest";
import { PREFS_PADRAO, dividirFrases, escolherVoz, generoDe, qualidade, vozesDaLingua, type VozInfo } from "@/lib/vozes";

const V = (name: string, lang = "pt-BR", localService = true): VozInfo => ({ name, lang, localService });
const aparelho = [V("Microsoft Maria Desktop - Portuguese (Brazil)"), V("Microsoft Francisca Online (Natural) - Portuguese (Brazil)", "pt-BR", false), V("Microsoft Antonio Online (Natural) - Portuguese (Brazil)", "pt-BR", false), V("Google português do Brasil", "pt-BR", false), V("Joana", "pt-PT"), V("Samantha", "en-US"), V("Google español", "es-ES", false)];

describe("escolha da voz", () => {
  it("a neural 'Natural' vence a voz antiga 'Desktop'", () => {
    expect(qualidade(aparelho[1])).toBeGreaterThan(qualidade(aparelho[0]));
    expect(escolherVoz(aparelho, PREFS_PADRAO)?.name).toMatch(/Natural/);
  });
  it("respeita o gênero e a escolha manual (se a voz ainda existe)", () => {
    expect(escolherVoz(aparelho, { ...PREFS_PADRAO, genero: "m" })?.name).toMatch(/Antonio/);
    expect(escolherVoz(aparelho, { ...PREFS_PADRAO, genero: "f" })?.name).toMatch(/Francisca/);
    expect(escolherVoz(aparelho, { ...PREFS_PADRAO, voz: "Google português do Brasil" })?.name).toBe("Google português do Brasil");
    expect(escolherVoz(aparelho, { ...PREFS_PADRAO, voz: "Voz que sumiu" })).not.toBeNull();
  });
  it("português do Brasil vem antes do de Portugal; língua sem voz devolve null", () => {
    expect(vozesDaLingua(aparelho, "pt-BR").map((v) => v.lang).slice(-1)).toEqual(["pt-PT"]);
    expect(escolherVoz(aparelho.filter((v) => !v.lang.startsWith("es")), { ...PREFS_PADRAO, lingua: "es-ES" })).toBeNull();
    expect(escolherVoz(aparelho, { ...PREFS_PADRAO, lingua: "en-US" })?.name).toBe("Samantha");
    expect(generoDe("Microsoft Antonio Online")).toBe("m");
    expect(generoDe("Voz X")).toBe("?");
  });
});

describe("fala em frases", () => {
  it("divide em frases e respeita o limite sem cortar palavras", () => {
    expect(dividirFrases("Olá. Tudo bem? Sim!", 200)).toEqual(["Olá. Tudo bem? Sim!"]);
    const longa = "palavra ".repeat(80).trim();
    const partes = dividirFrases(longa, 100);
    expect(partes.length).toBeGreaterThan(5);
    expect(partes.every((p) => p.length <= 100 && !p.startsWith(" ") && /^(palavra ?)+$/.test(p))).toBe(true);
    expect(dividirFrases("A. ".repeat(200), 50).every((p) => p.length <= 50)).toBe(true);
    expect(dividirFrases("   ")).toEqual([]);
    expect(dividirFrases("Primeira frase bem comprida que passa do limite. Segunda.", 30).join(" ")).toContain("Segunda.");
  });
});
