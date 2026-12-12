import { describe, expect, it, vi } from "vitest";
import { interpret, rotuloLigacao } from "@/lib/commands";
import { guardarLigacoes, lerLigacoes, MAX_ADIAMENTOS, MAX_LIGACOES, adiarLigacao, agendarLigacao, ligacaoDevida, removerLigacao } from "@/lib/ligacao";

const agora = new Date(2026, 11, 11, 15, 0, 0); // sexta, 15:00
const quando = (t: string) => {
  const it = interpret(t, agora);
  return it?.action.kind === "ligar" ? it.action.quando : null;
};
const em = (d: number, h: number, m = 0) => new Date(2026, 11, 11 + d, h, m).getTime();

describe("comando: me ligue", () => {
  it("hora no futuro do dia vale para hoje; hora que já passou vale para amanhã", () => {
    expect(quando("me ligue às 18h")).toBe(em(0, 18));
    expect(quando("me ligue às 7h")).toBe(em(1, 7));
    expect(quando("pode me ligar às 21h30")).toBe(em(0, 21, 30));
  });
  it("entende dia e hora, e tempo relativo", () => {
    expect(quando("me ligue amanhã às 6h30")).toBe(em(1, 6, 30));
    expect(quando("me liga em 10 minutos")).toBe(agora.getTime() + 600_000);
    expect(quando("liga pra mim daqui a 2 horas")).toBe(agora.getTime() + 7_200_000);
  });
  it("sem hora é agora; sem entender a hora não vira ligação", () => {
    expect(quando("me ligue")! - agora.getTime()).toBeLessThanOrEqual(3000);
    expect(quando("me ligue agora")! - agora.getTime()).toBeLessThanOrEqual(3000);
    expect(quando("me ligue quando puder")).toBeNull();
  });
  it("só amanhã, sem hora, usa 8h", () => {
    expect(quando("me ligue amanhã")).toBe(em(1, 8));
  });
  it("cancelar", () => {
    expect(interpret("cancele a ligação", agora)?.action.kind).toBe("cancelarLigacao");
    expect(interpret("cancela as ligações", agora)?.action.kind).toBe("cancelarLigacao");
  });
  it("não atrapalha outros comandos que começam com ligar", () => {
    expect(interpret("ligar modo voz", agora)?.action.kind).toBe("jarvis");
    expect(interpret("ligar o timer 10 minutos", agora)?.action.kind).toBe("timer");
  });
  it("rótulo legível", () => {
    expect(rotuloLigacao(em(0, 18), agora)).toBe("hoje às 18:00");
    expect(rotuloLigacao(em(1, 7), agora)).toContain("amanhã");
    expect(rotuloLigacao(agora.getTime() + 3000, agora)).toBe("agora");
  });
});

describe("agenda de ligações", () => {
  it("ordena, junta o mesmo minuto e limita a quantidade", () => {
    let l = agendarLigacao([], em(1, 9));
    l = agendarLigacao(l, em(0, 18));
    l = agendarLigacao(l, em(0, 18) + 20_000); // mesmo minuto
    expect(l.map((x) => x.quando)).toEqual([em(0, 18) + 20_000, em(1, 9)]);
    for (let i = 0; i < 20; i++) l = agendarLigacao(l, em(2, 8, i));
    expect(l.length).toBe(MAX_LIGACOES);
  });
  it("só toca quando a hora chega", () => {
    const l = agendarLigacao([], em(0, 18));
    expect(ligacaoDevida(l, em(0, 17, 59))).toBeUndefined();
    expect(ligacaoDevida(l, em(0, 18))?.id).toBe(l[0].id);
  });
  it("adiar empurra a hora; depois do limite descarta", () => {
    let l = agendarLigacao([], em(0, 18));
    const id = l[0].id;
    for (let i = 0; i < MAX_ADIAMENTOS; i++) {
      const r = adiarLigacao(l, id, 10, em(0, 18));
      expect(r.adiou).toBe(true);
      l = r.lista;
      expect(l[0].quando).toBe(em(0, 18, 10));
    }
    const fim = adiarLigacao(l, id, 10, em(0, 18));
    expect(fim.adiou).toBe(false);
    expect(fim.lista).toEqual([]);
  });
  it("remover tira só a escolhida", () => {
    const l = agendarLigacao(agendarLigacao([], em(1, 9)), em(0, 18));
    expect(removerLigacao(l, l[0].id)).toHaveLength(1);
  });
});

describe("armazenamento adulterado", () => {
  const fake = (valor: string | null) => {
    const m = new Map<string, string>();
    if (valor !== null) m.set("maximus.ligacoes.v1", valor);
    vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) });
  };
  it("descarta lixo, tipos errados e campos extras, e nunca lança", () => {
    fake("não é json");
    expect(lerLigacoes()).toEqual([]);
    fake(JSON.stringify({ a: 1 }));
    expect(lerLigacoes()).toEqual([]);
    fake(JSON.stringify([{ id: "a", quando: 5, adiamentos: 0 }, { id: "b", quando: "<img onerror=x>", adiamentos: 0 }, { id: "c", quando: 9, adiamentos: 0, extra: 1 }, { id: "d", quando: 7, adiamentos: 99 }]));
    expect(lerLigacoes().map((x) => x.id)).toEqual(["a"]);
  });
  it("grava e lê de volta", () => {
    fake(null);
    guardarLigacoes([{ id: "x", quando: 123, adiamentos: 1 }]);
    expect(lerLigacoes()).toEqual([{ id: "x", quando: 123, adiamentos: 1 }]);
    vi.unstubAllGlobals();
  });
});
