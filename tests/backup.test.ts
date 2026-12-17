import { describe, expect, it } from "vitest";
import { abrirBackup, coletar, criarBackup, ehSegredo, restaurarChaves, type Armazem } from "@/lib/backup";

const mk = (init: Record<string, string>): Armazem & { m: Map<string, string> } => {
  const m = new Map(Object.entries(init));
  return { m, get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) } as Armazem & { m: Map<string, string> };
};
const SENHA = "uma frase longa e boa 2026";

describe("backup cifrado local", () => {
  it("segredos nunca entram; dados do usuário entram; fora do prefixo é ignorado", () => {
    const a = mk({ "maximus.v1": "{}", "maximus.mem.rocky": "[]", "maximus.cowork.v1": "[]", "maximus.conselho.v1": "CHAVE-DE-IA", "maximus.conexoes.v1": "TOKEN", "maximus.motor.v1": "MOTOR", outra: "x" });
    const { c, excluidas } = coletar(a, []);
    expect(Object.keys(c.chaves).sort()).toEqual(["maximus.cowork.v1", "maximus.mem.rocky", "maximus.v1"]);
    expect(excluidas.sort()).toEqual(["maximus.conexoes.v1", "maximus.conselho.v1", "maximus.motor.v1"]);
    expect(ehSegredo("maximus.spotify.verificador")).toBe(true);
  });
  it("round-trip: cifra, não deixa texto legível, abre com a senha e restaura", async () => {
    const a = mk({ "maximus.v1": '{"tarefa":"comprar pão"}', "maximus.cowork.v1": "[]" });
    const { c } = coletar(a, [{ id: "d1", nome: "n.txt", tipo: "txt", texto: "conteúdo secreto do documento", criado: 1 }]);
    const arq = await criarBackup(c, SENHA);
    const bruto = JSON.stringify(arq);
    expect(bruto).not.toContain("comprar");
    expect(bruto).not.toContain("secreto");
    const aberto = await abrirBackup(JSON.parse(bruto), SENHA);
    expect(aberto.docs[0].texto).toContain("secreto");
    const destino = mk({});
    expect(restaurarChaves(destino, aberto)).toBe(2);
    expect(destino.m.get("maximus.v1")).toBe('{"tarefa":"comprar pão"}');
  }, 60_000);
  it("senha errada, adulteração e arquivo inválido falham sem vazar nada", async () => {
    const { c } = coletar(mk({ "maximus.v1": "{}" }), []);
    const arq = await criarBackup(c, SENHA);
    await expect(abrirBackup(arq, "outra frase igualmente longa")).rejects.toThrow(/Senha errada/);
    await expect(abrirBackup({ ...arq, carga: arq.carga.replace(/.$/, (x) => (x === "A" ? "B" : "A")) }, SENHA)).rejects.toThrow(/Senha errada ou arquivo alterado/);
    await expect(abrirBackup({ foo: 1 }, SENHA)).rejects.toThrow(/inválido/);
    await expect(criarBackup(c, "curta")).rejects.toThrow(/pelo menos/);
  }, 60_000);
  it("um arquivo malicioso não restaura segredo nem chave fora do prefixo", () => {
    const destino = mk({});
    const n = restaurarChaves(destino, { v: 1, criado: 0, docs: [], chaves: { "maximus.conselho.v1": "{\"groq\":\"x\"}", "maximus.motor.v1": "x", __proto__x: "y", "outra": "z", "maximus.v1": "ok" } });
    expect(n).toBe(1);
    expect([...destino.m.keys()]).toEqual(["maximus.v1"]);
  });
});
