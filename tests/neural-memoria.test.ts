import { describe, expect, it } from "vitest";
import { cosseno, treinarEmbeddings, vetorDe, vetorTexto, vizinhos, projetar3d } from "@/lib/neural/embeddings";
import { buscar, construirMemoria, passagensDeTexto, pensar, type Passagem } from "@/lib/neural/memoria";
import { passagensDoApp } from "@/lib/neural/corpus";
import { criarRng } from "@/lib/neural/rng";

/** Corpus sintético com dois assuntos que nunca se misturam: o modelo precisa descobrir isso sozinho. */
function corpusDuplo(): string[] {
  const rng = criarRng(5);
  const A = ["gato", "cachorro", "animal", "pelo", "ronronar", "latir", "veterinario", "ração", "coleira", "focinho"];
  const B = ["banco", "juros", "investimento", "dinheiro", "poupança", "inflação", "ações", "dívida", "orçamento", "renda"];
  const frases: string[] = [];
  for (let i = 0; i < 160; i++) {
    const lista = i % 2 ? A : B;
    const ws: string[] = [];
    for (let k = 0; k < 7; k++) ws.push(lista[rng.inteiro(lista.length)]);
    frases.push(ws.join(" "));
  }
  return frases;
}

describe("embeddings (word2vec do zero)", () => {
  it("palavras do mesmo assunto ficam mais perto do que palavras de assuntos diferentes", async () => {
    const e = await treinarEmbeddings(corpusDuplo(), { dim: 16, epocas: 12, semente: 1 });
    const v = (w: string) => vetorDe(e, e.indice.get(w)!);
    const dentro = (cosseno(v("gato"), v("cachorro")) + cosseno(v("banco"), v("juros")) + cosseno(v("animal"), v("pelo"))) / 3;
    const fora = (cosseno(v("gato"), v("juros")) + cosseno(v("banco"), v("cachorro")) + cosseno(v("animal"), v("dinheiro"))) / 3;
    expect(dentro).toBeGreaterThan(fora + 0.3);
    expect(e.perdas.at(-1)!).toBeLessThan(e.perdas[0]);
    const viz = vizinhos(e, "gato", 5).map((x) => x.palavra);
    expect(viz.filter((w) => ["cachorro", "animal", "pelo", "ronronar", "latir", "veterinario", "ração", "coleira", "focinho"].includes(w)).length).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it("é determinístico com a mesma semente e vetorTexto devolve vetor unitário", async () => {
    const a = await treinarEmbeddings(corpusDuplo(), { dim: 8, epocas: 3, semente: 9 });
    const b = await treinarEmbeddings(corpusDuplo(), { dim: 8, epocas: 3, semente: 9 });
    expect(Array.from(a.vec.slice(0, 16))).toEqual(Array.from(b.vec.slice(0, 16)));
    const v = vetorTexto(a, "gato e cachorro")!;
    expect(Math.hypot(...v)).toBeCloseTo(1, 8);
    expect(vetorTexto(a, "zzzz qqqq")).toBeNull();
  }, 60_000);

  it("a projeção 3D devolve um ponto por palavra dentro da esfera", async () => {
    const e = await treinarEmbeddings(corpusDuplo(), { dim: 16, epocas: 4 });
    const p = projetar3d(e, [...e.palavras.keys()], 3);
    expect(p).toHaveLength(e.palavras.length);
    expect(Math.max(...p.map((q) => Math.hypot(...q)))).toBeCloseTo(3, 6);
  }, 60_000);
});

describe("memória: busca e pensamento", () => {
  const textos: Passagem[] = [
    ...passagensDeTexto({ fonte: "doc", titulo: "Pets" }, corpusDuplo().filter((_, i) => i % 2).slice(0, 40).join(". ") + "."),
    ...passagensDeTexto({ fonte: "web", titulo: "Finanças", url: "https://exemplo.org/f" }, corpusDuplo().filter((_, i) => !(i % 2)).slice(0, 40).join(". ") + "."),
  ];

  it("a busca neural acha o assunto certo mesmo sem a palavra exata", async () => {
    const m = await construirMemoria(textos, { dim: 16, epocas: 10, semente: 2 });
    // "veterinario" e "ração" nunca aparecem juntos com "miar", mas "gato" puxa o mesmo assunto
    const r = buscar(m, "gato coleira", 3);
    expect(r.length).toBeGreaterThan(0);
    expect(r[0].passagem.titulo).toBe("Pets");
    const r2 = buscar(m, "juros e inflação", 3);
    expect(r2[0].passagem.titulo).toBe("Finanças");
    expect(buscar(m, "juros", 3, ["doc"])).toHaveLength(0);
  }, 60_000);

  it("pensar propaga a ativação: acende conceitos relacionados, sem sair do assunto", async () => {
    const m = await construirMemoria(textos, { dim: 16, epocas: 10, semente: 2 });
    const p = pensar(m, "gato");
    expect(p.conhecidas).toContain("gato");
    expect(p.passos.length).toBe(6);
    const nomes = p.conceitos.map((c) => c.palavra);
    expect(nomes).toContain("gato");
    expect(nomes.length).toBeGreaterThan(3);
    const pets = new Set(["gato", "cachorro", "animal", "pelo", "ronronar", "latir", "veterinario", "ração", "coleira", "focinho"]);
    expect(nomes.filter((n) => pets.has(n)).length / nomes.length).toBeGreaterThan(0.7);
    expect(pensar(m, "xyzzy plugh").conceitos).toHaveLength(0);
    expect(pensar(m, "xyzzy plugh").desconhecidas).toContain("xyzzy");
  }, 60_000);

  it("o corpus embutido do app produz uma memória útil em tempo razoável", async () => {
    const ps = passagensDoApp();
    expect(ps.length).toBeGreaterThan(100);
    const t0 = Date.now();
    const m = await construirMemoria(ps, { epocas: 8 });
    expect(Date.now() - t0).toBeLessThan(40_000);
    console.log("STATS", ps.length, m.emb.palavras.length, Date.now() - t0, "ms", m.emb.perdas.map((x) => x.toFixed(2)).join(","));
    expect(m.emb.palavras.length).toBeGreaterThan(500);
    const r = buscar(m, "como criar um hábito e manter constância", 3);
    expect(r.length).toBeGreaterThan(0);
    expect(r.some((a) => /h[áa]bito/i.test(a.passagem.titulo + a.passagem.texto))).toBe(true);
  }, 120_000);
});
