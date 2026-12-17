import { describe, expect, it } from "vitest";
import { analisar, apagar, backlinks, buscarHibrido, carregar, criar, grafo, layout, naoResolvidos, salvar, type Nota } from "@/lib/notasCerebro";

const nova = (ns: Nota[], t: string, c: string) => criar(ns, t, c).notas;

describe("cérebro conectado", () => {
  it("lê links, tags e propriedades no estilo do Obsidian", () => {
    const a = analisar({ id: "1", titulo: "X", corpo: "---\nstatus: ativo\ntags: [fé, estudo]\n---\nVeja [[Tomás de Aquino|Tomás]] e [[Suma#Parte 1]] #Filosofia" });
    expect(a.links).toEqual(["Tomás de Aquino", "Suma"]);
    expect(a.props.status).toBe("ativo");
    expect(a.tags).toEqual(expect.arrayContaining(["filosofia", "fe", "estudo"]));
  });
  it("backlinks ignoram acento e maiúscula; links sem nota aparecem como não resolvidos", () => {
    let ns: Nota[] = [];
    ns = nova(ns, "Tomás de Aquino", "doutor");
    ns = nova(ns, "Resumo", "leia [[tomas de aquino]] e [[Agostinho]]");
    const alvo = ns.find((n) => n.titulo === "Tomás de Aquino")!;
    expect(backlinks(ns, alvo.id).map((n) => n.titulo)).toEqual(["Resumo"]);
    expect(naoResolvidos(ns)).toEqual(["Agostinho"]);
  });
  it("recusa título vazio e duplicado", () => {
    const a = criar([], "  ", "x");
    expect(a.erro).toBeTruthy();
    const b = criar(criar([], "Ideia", "").notas, "ideia", "");
    expect(b.erro).toMatch(/Já existe/);
  });
  it("grafo liga notas, tags e documentos pelo nome; o desenho é determinístico e fica na área", () => {
    let ns: Nota[] = [];
    ns = nova(ns, "A", "[[B]] [[Livro]] #x");
    ns = nova(ns, "B", "volta [[A]]");
    const docs = [{ id: "d1", nome: "Livro.pdf", texto: "conteúdo" }];
    const g = grafo(ns, docs);
    expect(g.nos.map((n) => n.tipo).sort()).toEqual(["doc", "nota", "nota", "tag"]);
    expect(g.arestas.filter((e) => e.tipo === "link")).toHaveLength(2);
    const p1 = layout(g), p2 = layout(g);
    expect([...p1]).toEqual([...p2]);
    for (const [x, y] of p1.values()) { expect(x).toBeGreaterThanOrEqual(20); expect(y).toBeLessThanOrEqual(400); }
  });
  it("busca híbrida acha pelo texto, pelo título e pela tag, e explica o motivo", () => {
    let ns: Nota[] = [];
    ns = nova(ns, "Hábitos de sono", "dormir cedo melhora o foco #saude");
    ns = nova(ns, "Planilha", "gastos do mês");
    const docs = [{ id: "d", nome: "Manual.txt", texto: "o sono profundo consolida a memória" }];
    const r = buscarHibrido(ns, docs, "sono");
    expect(r[0].titulo).toBe("Hábitos de sono");
    expect(r[0].motivos).toContain("título");
    expect(r.map((x) => x.titulo)).toContain("Manual.txt");
    expect(r.map((x) => x.titulo)).not.toContain("Planilha");
    expect(buscarHibrido(ns, docs, "saude")[0].motivos).toContain("tag");
    expect(buscarHibrido(ns, docs, "")).toEqual([]);
  });
  it("persiste e descarta lixo ao carregar", () => {
    const mem: Record<string, string> = {};
    const ls = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => void (mem[k] = v) };
    const ns = nova([], "N", "c");
    salvar(ls, ns);
    expect(carregar(ls)).toHaveLength(1);
    mem["maximus.cerebro.v1"] = JSON.stringify([{ x: 1 }, "lixo", ...ns]);
    expect(carregar(ls)).toHaveLength(1);
    expect(apagar(ns, ns[0].id)).toEqual([]);
  });
});
