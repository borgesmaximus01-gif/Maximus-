import { describe, expect, it } from "vitest";
import { AGENTS } from "@/lib/agents";
import { AUXILIARES, AUXILIAR_IDS, auxiliaresDe, ehAuxiliar } from "@/lib/auxiliares";
import { identidade, perfilDe } from "@/lib/agente/especialistas";
import { promptDoAgente } from "@/lib/agente/motor";
import { FERRAMENTAS_META } from "@/lib/agente/meta";
import { chaveDe } from "@/lib/agente/diario";
import { chaveDiario, lerDiarios, montar } from "@/lib/escritorio";
import { PAPEIS } from "@/lib/ciclo/roster";

describe("26 auxiliares", () => {
  it("são 26, com ids únicos aux01–aux26 e o superior certo por faixa", () => {
    expect(AUXILIARES).toHaveLength(26);
    expect(new Set(AUXILIAR_IDS).size).toBe(26);
    const sup = (a: number, b: number) => new Set(AUXILIARES.filter((x) => x.n >= a && x.n <= b).map((x) => x.superior));
    expect([...sup(1, 5)]).toEqual(["apogeu"]);
    expect([...sup(6, 10)]).toEqual(["royal"]);
    expect([...sup(11, 15)]).toEqual(["courage"]);
    expect([...sup(16, 20)]).toEqual(["spartacus"]);
    expect([...sup(21, 25)]).toEqual(["colosso"]);
    expect([...sup(26, 26)]).toEqual(["prime"]);
    expect(auxiliaresDe("apogeu")).toHaveLength(5);
    expect(AUXILIARES.every((x) => AGENTS[x.superior])).toBe(true);
  });
  it("ferramentas existem e são subconjunto das de um agente da mesma área (nada além do superior)", () => {
    const reais = new Set(FERRAMENTAS_META.map((f) => f.nome));
    for (const x of AUXILIARES) {
      expect(x.ferramentas.every((f) => reais.has(f))).toBe(true);
      const sup = perfilDe(x.superior).ferramentas;
      expect(x.ferramentas.every((f) => sup.includes(f))).toBe(true);
      expect(x.ferramentas.length).toBeLessThanOrEqual(sup.length);
    }
  });
  it("identidade e perfil funcionam no laço do agente, com o superior no prompt", () => {
    const q = identidade("aux07");
    expect(q.superior).toBe("Royal");
    expect(q.nome).toContain("Calendário editorial");
    expect(perfilDe("aux07").ferramentas).not.toContain("buscar_web");
    expect(perfilDe("aux02").ferramentas).toContain("buscar_web");
    const p = promptDoAgente([], [], new Date(0), q);
    expect(p).toContain("auxiliar de Royal");
    expect(p).toContain("RASCUNHO");
  });
  it("memória isolada: cada auxiliar tem a sua chave de diário, igual no escritório", () => {
    const chaves = new Set(AUXILIAR_IDS.map((i) => chaveDe(i)));
    expect(chaves.size).toBe(26);
    expect(AUXILIAR_IDS.every((i) => chaveDe(i) === chaveDiario(i))).toBe(true);
  });
  it("o ciclo usa a mesma fonte: 53 papéis", () => {
    expect(PAPEIS).toHaveLength(53);
    expect(PAPEIS.filter((p) => p.auxiliar).map((p) => p.id)).toEqual(AUXILIAR_IDS);
    expect(ehAuxiliar("max")).toBe(false);
  });
  it("escritório: auxiliares aparecem sob o superior, lendo o diário real, sem aparecer como ocupados", () => {
    const m: Record<string, string> = { [chaveDiario("aux07")]: JSON.stringify([{ pedido: "calendário de maio", quando: "t" }]) };
    const e = montar([], {}, lerDiarios({ getItem: (k) => m[k] ?? null }));
    expect(e.auxiliares).toHaveLength(26);
    expect(e.estacoes).toHaveLength(Object.keys(AGENTS).length);
    const a = e.auxiliares.find((x) => x.id === "aux07")!;
    expect(a.superior).toBe("royal");
    expect(a.diario.entradas).toBe(1);
    expect(a.estado).toBe("livre");
    expect(e.salas.find((s) => s.area === "Imperium")!.auxiliares).toHaveLength(25);
  });
});
