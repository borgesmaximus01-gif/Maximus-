import { describe, expect, it } from "vitest";
import { interpret } from "@/lib/commands";
import { CORES, CenaSchema, MAX_OBJS, acharAlvo, casa, criar, mudar, remover } from "@/lib/studio";
import { emptyState, parseState } from "@/lib/store";

const NOW = new Date(2026, 11, 10, 9, 0);
const ia = (t: string) => interpret(t, NOW)?.action;

describe("estúdio 3D: comandos", () => {
  it("criar com cor, tamanho e posição", () => {
    expect(ia("crie um cubo vermelho grande à direita")).toMatchObject({ kind: "estAdd", forma: "cubo", cor: CORES.vermelho, esc: 1.8, pos: [2.8, 0, 0] });
    expect(ia("adicione 3 esferas azuis")).toMatchObject({ kind: "estAdd", forma: "esfera", n: 3, cor: CORES.azul });
    expect(ia("faz um cone amarelo pequeno")).toMatchObject({ kind: "estAdd", forma: "cone", esc: 0.65 });
    expect(ia("coloque uma rosca dourada")).toMatchObject({ kind: "estAdd", forma: "toro", cor: CORES.dourado });
  });
  it("limita a quantidade por comando", () => {
    expect(ia("crie 50 cubos")).toMatchObject({ kind: "estAdd", n: 5 });
  });
  it("pintar, aumentar, mover, apagar e limpar", () => {
    expect(ia("pinte o cubo de azul")).toMatchObject({ kind: "estMudar", alvo: { forma: "cubo" }, cor: CORES.azul });
    expect(ia("pinte tudo de rosa")).toMatchObject({ kind: "estMudar", alvo: "todos", cor: CORES.rosa });
    expect(ia("mude a esfera para verde")).toMatchObject({ kind: "estMudar", cor: CORES.verde });
    expect(ia("aumente o cone")).toMatchObject({ kind: "estMudar", fator: 1.4 });
    expect(ia("diminua o cubo vermelho")).toMatchObject({ kind: "estMudar", fator: 0.7, alvo: { forma: "cubo", cor: CORES.vermelho } });
    expect(ia("mova o cubo para a esquerda")).toMatchObject({ kind: "estMudar", dir: "esquerda" });
    expect(ia("apague a esfera")).toMatchObject({ kind: "estRemover", alvo: { forma: "esfera" } });
    expect(ia("limpe o estúdio")).toMatchObject({ kind: "estRemover", alvo: "todos" });
    expect(ia("monte uma casa")).toMatchObject({ kind: "estCasa" });
  });
  it("não sequestra tarefas, metas nem conversa", () => {
    expect(ia("crie uma tarefa para comprar uma caixa amanhã")?.kind).toBe("addTask");
    expect(ia("adicione tarefa montar a coluna do relatório")?.kind).toBe("addTask");
    expect(String(ia("crie um plano de estudos para a prova")?.kind)).not.toMatch(/^est/);
    expect(ia("faça um plano de treino")).toBeUndefined();
    expect(ia("apague a tarefa dentista")?.kind).toBe("removeTask");
    expect(ia("o cubo mágico é difícil?")).toBeUndefined();
    expect(ia("abra o estúdio")).toMatchObject({ kind: "openTab", tab: "estudio" });
  });
});

describe("estúdio 3D: cena", () => {
  it("criar apoia no chão, não empilha no centro e respeita o teto", () => {
    let o = criar([], { forma: "cubo", esc: 2 });
    expect(o[0].pos[1]).toBe(1);
    o = criar(o, { forma: "esfera" });
    expect(o[1].pos).not.toEqual(o[0].pos);
    let cheio = o;
    for (let i = 0; i < MAX_OBJS + 5; i++) cheio = criar(cheio, { forma: "cubo" });
    expect(cheio).toHaveLength(MAX_OBJS);
    expect(criar([], { forma: "cubo", esc: 99 })[0].esc).toBe(4);
  });
  it("o alvo 'o cubo' é o mais recente e filtra por cor", () => {
    let o = criar([], { forma: "cubo", cor: CORES.vermelho });
    o = criar(o, { forma: "cubo", cor: CORES.azul });
    expect(acharAlvo(o, { forma: "cubo" })[0].cor).toBe(CORES.azul);
    expect(acharAlvo(o, { forma: "cubo", cor: CORES.vermelho })[0].cor).toBe(CORES.vermelho);
    expect(acharAlvo(o, { forma: "cone" })).toEqual([]);
    expect(acharAlvo(o, "todos")).toHaveLength(2);
  });
  it("mudar e remover mantêm tudo dentro dos limites", () => {
    let o = criar([], { forma: "cubo", pos: [5.5, 0, 0], esc: 3.5 });
    o = mudar(o, { forma: "cubo" }, { dir: "direita", passo: 5, fator: 2 }).objs;
    expect(o[0].pos[0]).toBe(6);
    expect(o[0].esc).toBe(4);
    expect(mudar(o, { forma: "cone" }, { cor: CORES.azul }).n).toBe(0);
    expect(remover(o, "todos").objs).toEqual([]);
  });
  it("a casa de exemplo é válida no schema", () => {
    expect(CenaSchema.safeParse(casa()).success).toBe(true);
  });
  it("estado salvo com cena passa; cena adulterada é recusada", () => {
    const s = { ...emptyState(), estudio: casa() };
    expect(parseState(JSON.parse(JSON.stringify(s)))).not.toBeNull();
    for (const mut of [(o: any) => (o.forma = "<img>"), (o: any) => (o.cor = "red"), (o: any) => (o.pos = [99, 0, 0]), (o: any) => (o.esc = -1), (o: any) => (o.extra = 1)]) {
      const ruim = JSON.parse(JSON.stringify(s));
      mut(ruim.estudio[0]);
      expect(parseState(ruim)).toBeNull();
    }
  });
});
