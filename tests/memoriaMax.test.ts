import { describe, expect, it } from "vitest";
import { buscar, esquecer, gravar, ler, paraPrompt, podarExpirados, salvar, LIMITE_ITENS, type Entrada } from "@/lib/memoriaMax";

const e = (p: Partial<Entrada> = {}): Entrada => ({ categoria: "semantica", titulo: "Sono", texto: "Dormir bem consolida a memória", natureza: "fato", origem: "dono", ...p });
const mem = () => { const d: Record<string, string> = {}; return { getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => void (d[k] = v) }; };

describe("memória estruturada do Max", () => {
  it("guarda, edita (mesmo id) e esquece", () => {
    let l = salvar([], e(), 1000);
    const id = l[0].id;
    l = salvar(l, { ...e({ texto: "Texto corrigido" }), id }, 2000);
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ texto: "Texto corrigido", criada: 1000, atualizada: 2000 });
    expect(esquecer(l, id)).toEqual([]);
  });
  it("itens expirados não aparecem na busca e são podados", () => {
    const l = salvar(salvar([], e({ titulo: "Velho", expira: 1500 }), 1000), e({ titulo: "Novo" }), 1000);
    expect(buscar(l, { agora: 2000 }).map((i) => i.titulo)).toEqual(["Novo"]);
    expect(podarExpirados(l, 2000)).toHaveLength(1);
  });
  it("memória de agente é isolada: outro agente não vê; o dono vê", () => {
    const l = salvar(salvar([], e({ categoria: "agente", agente: "honor", titulo: "Auditoria" }), 1), e({ titulo: "Geral" }), 1);
    expect(buscar(l, { leitor: "magno" }).map((i) => i.titulo)).toEqual(["Geral"]);
    expect(buscar(l, { leitor: "honor" }).map((i) => i.titulo).sort()).toEqual(["Auditoria", "Geral"]);
    expect(buscar(l, { leitor: "dono" })).toHaveLength(2);
  });
  it("agente sem dono do item é recusado", () => {
    expect(() => salvar([], e({ categoria: "agente" }))).toThrow();
  });
  it("busca por palavras ignora acento e ordena por acerto", () => {
    let l = salvar([], e({ titulo: "Hábito", texto: "Pequenos passos criam hábito" }), 1);
    l = salvar(l, e({ titulo: "Juros", texto: "Juros compostos crescem" }), 2);
    expect(buscar(l, { consulta: "habito" })[0].titulo).toBe("Hábito");
    expect(buscar(l, { consulta: "xyz" })).toEqual([]);
  });
  it("hipótese vai ao prompt marcada como hipótese", () => {
    const l = salvar([], e({ natureza: "hipotese", texto: "Talvez prefira manhãs" }), 1);
    expect(paraPrompt(l)[0].trecho).toMatch(/^\(hipótese/);
  });
  it("persiste e descarta lixo ao ler", () => {
    const a = mem();
    const l = salvar([], e(), 1);
    expect(gravar(l, a)).toBe(true);
    expect(ler(a)).toHaveLength(1);
    a.setItem("maximus.memoria.v1", JSON.stringify([...l, { lixo: true }]));
    expect(ler(a)).toHaveLength(1);
    a.setItem("maximus.memoria.v1", "{ruim");
    expect(ler(a)).toEqual([]);
  });
  it("tem teto e recusa quando cheia", () => {
    let l: ReturnType<typeof salvar> = [];
    for (let i = 0; i < LIMITE_ITENS; i++) l = salvar(l, e({ titulo: `t${i}` }), 1);
    expect(() => salvar(l, e({ titulo: "extra" }), 2)).toThrow(/cheia/);
  });
});
