import { describe, expect, it } from "vitest";
import { blocos, latexParaMath, realcar, TAGS_MATH, trechos, type MNode } from "@/lib/mdx";

const tags = (n: MNode, acc: string[] = []): string[] => {
  acc.push(n.n);
  if ("c" in n) n.c.forEach((x) => tags(x, acc));
  return acc;
};
const texto = (n: MNode): string => ("t" in n ? n.t : n.c.map(texto).join(""));

describe("LaTeX -> MathML", () => {
  it("fração, raiz, potência e índice", () => {
    const m = latexParaMath("\\frac{a+b}{2} + \\sqrt{x^2} + x_i")!;
    const t = tags(m);
    expect(t).toEqual(expect.arrayContaining(["mfrac", "msqrt", "msup", "msub"]));
  });
  it("gregas, operadores e somatório com limites", () => {
    const m = latexParaMath("\\sum_{i=1}^{n} \\alpha_i \\leq \\infty")!;
    expect(tags(m)).toContain("munderover");
    expect(texto(m)).toContain("α");
    expect(texto(m)).toContain("≤");
    expect(texto(m)).toContain("∞");
  });
  it("raiz com índice e \\text", () => {
    const m = latexParaMath("\\sqrt[3]{8} = 2 \\text{ cm}")!;
    expect(tags(m)).toContain("mroot");
    expect(texto(m)).toContain(" cm");
  });
  it("só gera elementos da lista permitida, mesmo com entrada hostil", () => {
    const hostis = [
      "\\href{javascript:alert(1)}{x}",
      "\\htmlClass{x}{y}",
      "<img src=x onerror=window.__xss=1>",
      "\\begin{pmatrix} a & b \\end{pmatrix}",
      "}}}}{{{{^^__\\frac",
      "\\input{/etc/passwd}",
      "\\unknown\\unknown2{{",
    ];
    for (const h of hostis) {
      const m = latexParaMath(h);
      expect(m).not.toBeNull();
      for (const t of tags(m!)) expect(TAGS_MATH.has(t)).toBe(true);
    }
    // o texto hostil só sobrevive como texto literal
    expect(texto(latexParaMath("\\href{javascript:alert(1)}{x}")!)).toContain("\\href");
  });
  it("recusa entradas gigantes ou aninhadas demais sem travar", () => {
    expect(latexParaMath("x".repeat(5000))).toBeNull();
    expect(latexParaMath("{".repeat(500) + "x" + "}".repeat(500))).toBeNull();
    expect(latexParaMath("\\frac{".repeat(100) + "x" + "}{1}".repeat(100))).toBeNull();
    const t0 = Date.now();
    latexParaMath("x^".repeat(900));
    expect(Date.now() - t0).toBeLessThan(500);
  });
});

describe("blocos e trechos", () => {
  it("separa código, fórmula em destaque, lista e parágrafo", () => {
    const b = blocos("Olá\n\n```python\nprint(1)\n```\n$$E = mc^2$$\n- a\n- b\n\\[ x^2 \\]");
    expect(b.map((x) => x.k)).toEqual(["p", "code", "math", "ul", "math"]);
    expect(b[1]).toMatchObject({ lang: "python", code: "print(1)" });
  });
  it("fórmula em várias linhas e código sem fechar", () => {
    expect(blocos("$$\na^2 +\nb^2\n$$")[0]).toMatchObject({ k: "math" });
    expect(blocos("```js\nconst a = 1;")[0]).toMatchObject({ k: "code", code: "const a = 1;" });
  });
  it("não confunde dinheiro com fórmula", () => {
    expect(trechos("custa R$ 5 e R$ 10 hoje").every((t) => t.k === "t")).toBe(true);
    expect(trechos("pague $5 e depois $10").every((t) => t.k === "t")).toBe(true);
  });
  it("acha fórmula, código, negrito e itálico no meio do texto", () => {
    const t = trechos("A área é $\\pi r^2$, use `calc()` e **atenção** com _isto_.");
    expect(t.map((x) => x.k)).toEqual(["t", "m", "t", "code", "t", "b", "t", "i", "t"]);
  });
  it("snake_case não vira itálico", () => {
    expect(trechos("abra meu_arquivo_final agora").every((t) => t.k === "t")).toBe(true);
  });
});

describe("realce de código", () => {
  const tipos = (code: string, lang: string) => realcar(code, lang).filter((x) => x.t !== "txt").map((x) => `${x.t}:${x.s}`);
  it("JavaScript", () => {
    expect(tipos('const n = 42; // fim\nconsole.log("oi")', "js")).toEqual(["kw:const", "num:42", "com:// fim", "str:\"oi\""].slice(0, 3).concat(["fn:log", 'str:"oi"']).filter(Boolean) as string[]);
  });
  it("Python", () => {
    const t = tipos("def f(x):\n    return 'a'  # nota", "python");
    expect(t).toEqual(expect.arrayContaining(["kw:def", "kw:return", "str:'a'", "com:# nota"]));
  });
  it("SQL ignora maiúsculas e JSON destaca valores", () => {
    expect(tipos("SELECT * FROM t WHERE a = 1", "sql")).toEqual(expect.arrayContaining(["kw:SELECT", "kw:FROM", "kw:WHERE", "num:1"]));
    expect(tipos('{"a": true, "b": 2}', "json")).toEqual(expect.arrayContaining(['str:"a"', "kw:true", "num:2"]));
  });
  it("HTML marca as tags e não perde texto", () => {
    const code = '<div class="a">oi</div>';
    expect(realcar(code, "html").map((x) => x.s).join("")).toBe(code);
  });
  it("sempre devolve exatamente o código original, em qualquer linguagem", () => {
    const amostras = ["const a = `x ${y}` /* c", "'abc", '"abc', "```", "<<<>>>", "\u0000\n\n\t", "a".repeat(100)];
    for (const lang of ["js", "python", "bash", "sql", "json", "html", "desconhecida"]) {
      for (const a of amostras) expect(realcar(a, lang).map((x) => x.s).join("")).toBe(a);
    }
  });
  it("código enorme não é processado", () => {
    expect(realcar("a ".repeat(30000), "js")).toHaveLength(1);
  });
});
