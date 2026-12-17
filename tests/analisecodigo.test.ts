import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { ciclos, construir, ehTeste, especificadores, impacto, resolver, semImportador, testesAfetados } from "@/lib/analiseCodigo";

describe("análise estrutural (arquivos pequenos, resultado conhecido)", () => {
  const g = construir([
    { path: "src/a.ts", texto: `import { b } from "./b"; export const a = 1; // import x from "./fantasma"` },
    { path: "src/b.ts", texto: `import c from "./c/index"; import "react"; export function b() {}` },
    { path: "src/c/index.ts", texto: `export type C = 1; import("@/a")` },
    { path: "src/ciclo1.ts", texto: `import "./ciclo2"` },
    { path: "src/ciclo2.ts", texto: `import "./ciclo1"` },
    { path: "tests/a.test.ts", texto: `import { a } from "@/a"; import "vitest"` },
    { path: "src/solto.ts", texto: `export const x = 1` },
  ]);
  it("imports resolvidos (relativo, index, alias @/), externos separados, comentário ignorado", () => {
    expect(g.importa.get("src/a.ts")).toEqual(["src/b.ts"]);
    expect(g.importa.get("src/b.ts")).toEqual(["src/c/index.ts"]);
    expect(g.importa.get("src/c/index.ts")).toEqual(["src/a.ts"]);
    expect(g.externos.get("src/b.ts")).toEqual(["react"]);
    expect(g.naoResolvidos).toEqual([]);
    expect(g.exportacoes.get("src/a.ts")).toEqual(["a"]);
  });
  it("impacto transitivo com distância, e testes afetados", () => {
    expect(impacto(g, "src/b.ts").map((x) => [x.arquivo, x.distancia])).toEqual([["src/a.ts", 1], ["src/c/index.ts", 2], ["tests/a.test.ts", 2]]);
    expect(testesAfetados(g, "src/c/index.ts")).toEqual(["tests/a.test.ts"]);
  });
  it("ciclos e arquivos sem importador", () => {
    expect(ciclos(g).map((c) => c.join(",")).sort()).toEqual(["src/a.ts,src/b.ts,src/c/index.ts", "src/ciclo1.ts,src/ciclo2.ts"]);
    expect(semImportador(g)).toEqual(["src/solto.ts"]);
  });
  it("especificadores: import type, export from, require, dinâmico", () => {
    expect(especificadores(`import type { A } from "./a"; export * from "./b"; export { c } from "./c"; const d = require("./d"); import("./e")`).sort()).toEqual(["./a", "./b", "./c", "./d", "./e"]);
    expect(resolver("src/x.ts", "./nao", new Set(["src/x.ts"]))).toBeNull();
    expect(ehTeste("e2e/app.spec.ts")).toBe(true);
  });
});

describe("análise do PRÓPRIO repositório (dados reais)", () => {
  const raiz = process.cwd();
  const ler = (d: string, acc: { path: string; texto: string }[] = []) => {
    for (const n of readdirSync(join(raiz, d))) {
      const rel = `${d}/${n}`;
      if (statSync(join(raiz, rel)).isDirectory()) { if (!["node_modules", ".next", "vendor", "real"].includes(n)) ler(rel, acc); } else if (/\.(ts|tsx)$/.test(n)) acc.push({ path: rel, texto: readFileSync(join(raiz, rel), "utf8") });
    }
    return acc;
  };
  // o teste da própria análise tem imports dentro de strings (limite léxico declarado), então fica fora do corpus
  const arquivos = [...ler("src"), ...ler("tests")].filter((a) => !/(analisecodigo|skills)\.test\.ts$/.test(a.path));
  const g = construir(arquivos);
  it("todo import interno do projeto resolve", () => {
    expect(g.naoResolvidos).toEqual([]);
    expect(g.arquivos.length).toBeGreaterThan(150);
  });
  it("mudar agentes.ts afeta o orquestrador e testes", () => {
    const imp = impacto(g, "src/lib/nucleo/agentes.ts").map((x) => x.arquivo);
    expect(imp).toContain("src/lib/nucleo/orquestrador.ts");
    expect(testesAfetados(g, "src/lib/nucleo/agentes.ts")).toContain("tests/nucleo-agentes.test.ts");
  });
  it("o núcleo (src/lib/nucleo) não tem ciclo de importação", () => {
    expect(ciclos(g).filter((c) => c.some((f) => f.startsWith("src/lib/nucleo/")))).toEqual([]);
  });
});
