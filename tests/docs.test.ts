import { describe, expect, it } from "vitest";
import { buscarTrechos, dividir, limparTexto, nomeSeguro, partes, tipoDe, validarArquivo, type Doc } from "@/lib/docs";

const doc = (id: string, nome: string, texto: string): Doc => ({ id, nome, tipo: "txt", texto, criado: 1 });

describe("meus documentos", () => {
  it("valida tipo, tamanho e limite antes de ler", () => {
    expect(validarArquivo("a.txt", 100, 0)).toBeNull();
    expect(validarArquivo("a.exe", 100, 0)).toMatch(/Formato/);
    expect(validarArquivo("a.html", 100, 0)).toMatch(/Formato/);
    expect(validarArquivo("a.txt.exe", 100, 0)).toMatch(/Formato/);
    expect(validarArquivo("a.txt", 0, 0)).toMatch(/vazio/);
    expect(validarArquivo("a.txt", 3 * 1024 * 1024, 0)).toMatch(/grande/);
    expect(validarArquivo("a.pdf", 15 * 1024 * 1024, 0)).toBeNull();
    expect(validarArquivo("a.pdf", 21 * 1024 * 1024, 0)).toMatch(/grande/);
    expect(validarArquivo("a.txt", 10, 200)).toMatch(/Limite/);
    expect(tipoDe("L.PDF")).toBe("pdf");
    expect(tipoDe("n.md")).toBe("md");
  });
  it("limpa controle e bidi, mas mantém quebras de linha", () => {
    expect(limparTexto("a\u0000b‮c\r\nd⁦")).toBe("abc\nd");
    expect(nomeSeguro("../../etc/passwd‮.txt")).not.toMatch(/[\\/‮]/);
    expect(nomeSeguro("   ")).toBe("documento");
  });
  it("divide em trechos que respeitam o tamanho e não perdem texto", () => {
    const texto = Array.from({ length: 60 }, (_, i) => `Frase número ${i} do texto de teste.`).join(" ") + "\n\nOutro parágrafo curto.";
    const ps = dividir(texto, 300);
    expect(ps.length).toBeGreaterThan(5);
    for (const p of ps) expect(p.length).toBeLessThanOrEqual(300);
    expect(ps.join(" ").replace(/\s+/g, " ")).toContain("Frase número 59 do texto de teste. Outro parágrafo curto.");
  });
  it("busca sem acento, ordena por relevância e respeita o limite", () => {
    const d = [doc("a1", "sono.txt", "A memória se consolida durante o sono profundo. Dormir pouco prejudica a memória."), doc("b2", "outro.txt", "Receita de bolo de cenoura com cobertura de chocolate.")];
    const r = buscarTrechos(d, "memoria sono");
    expect(r).toHaveLength(1);
    expect(r[0].doc).toBe("sono.txt");
    expect(buscarTrechos(d, "xyz")).toEqual([]);
    expect(buscarTrechos(d, "ab")).toEqual([]);
    expect(buscarTrechos(Array.from({ length: 30 }, (_, i) => doc(`x${i}0000`, `d${i}`, "sono sono sono")), "sono", 8)).toHaveLength(8);
  });
  it("destaque devolve só texto: HTML no documento nunca vira marcação", () => {
    const hostil = '<img src=x onerror="alert(1)"> memória';
    const ps = partes(hostil, "memoria");
    expect(ps.map((p) => p.t).join("")).toBe(hostil);
    expect(ps.some((p) => p.hit && p.t === "memória")).toBe(true);
  });
});
