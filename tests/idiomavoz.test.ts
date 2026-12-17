import { describe, expect, it } from "vitest";
import { detectarIdioma, escolherVoz } from "@/lib/idiomaVoz";

describe("idioma da voz (pt/en/es)", () => {
  it("detecta pelo texto; incerto cai em português", () => {
    expect(detectarIdioma("Você não precisa fazer isso para ficar com ela, mas também pode")).toBe("pt");
    expect(detectarIdioma("What do you think about the plan and this schedule for your team?")).toBe("en");
    expect(detectarIdioma("No sé qué hacer con los problemas de la organización, pero también quiero ayudar")).toBe("es");
    expect(detectarIdioma("ok")).toBe("pt");
    expect(detectarIdioma("123 456 789")).toBe("pt");
  });
  it("escolhe a voz do idioma, preferindo a variante exata", () => {
    const v = [{ lang: "en-GB" }, { lang: "es-MX" }, { lang: "es-ES" }, { lang: "pt-PT" }];
    expect(escolherVoz(v, "es")?.lang).toBe("es-ES");
    expect(escolherVoz(v, "pt")?.lang).toBe("pt-PT");
    expect(escolherVoz([{ lang: "fr-FR" }], "en")).toBeUndefined();
  });
});
