import { describe, expect, it } from "vitest";
import { Traces, analisar, estrategia } from "@/lib/nucleo/traces";
import { rotear, type Provedor } from "@/lib/nucleo/modelos";
import { planoLocal } from "@/lib/nucleo/planejador";
import { criarRegistro } from "@/lib/nucleo/ferramentas";
import { analisar as analisarPedido } from "@/lib/nucleo/intencao";

const agora = Date.UTC(2026, 11, 10);
const H = 3_600_000;
const todos = new Set<Provedor>(["groq", "openrouter", "nvidia"]);

function historico() {
  const t = new Traces();
  // o modelo principal no Groq bate no limite quase sempre; a reserva responde bem
  for (let i = 0; i < 10; i++) t.registrar({ tipo: "modelo", alvo: "groq|openai/gpt-oss-120b", ok: i < 3, erro: i < 3 ? undefined : "limite de taxa (http 429)", status: 429, ms: 900, t: agora - i * H });
  for (let i = 0; i < 8; i++) t.registrar({ tipo: "modelo", alvo: "openrouter|openai/gpt-oss-120b:free", ok: true, ms: 4000, t: agora - i * H });
  // uma ferramenta que quase sempre dá tempo esgotado
  for (let i = 0; i < 7; i++) t.registrar({ tipo: "ferramenta", alvo: "web.ler", ok: i === 0, erro: i === 0 ? undefined : "web.ler demorou demais.", t: agora - i * H });
  for (let i = 0; i < 4; i++) t.registrar({ tipo: "ferramenta", alvo: "biblioteca.buscar", ok: true, ms: 12, t: agora - i * H });
  return t;
}

describe("aprendizado por traces", () => {
  it("acha falhas recorrentes e diz o que fazer", () => {
    const a = analisar(historico().itens, agora);
    const padroes = a.padroes.map((p) => `${p.tipo}:${p.alvo}`);
    expect(padroes).toEqual(expect.arrayContaining(["modelo:groq|openai/gpt-oss-120b", "ferramenta:web.ler"]));
    expect(a.padroes.find((p) => p.alvo === "web.ler")!.sugestao).toMatch(/prazo|evitar/);
    expect(a.padroes.find((p) => p.alvo.startsWith("groq"))!.sugestao).toMatch(/limite/);
    expect(a.padroes.some((p) => p.alvo === "biblioteca.buscar")).toBe(false);
    expect(a.porAlvo["ferramenta:biblioteca.buscar"].msMedio).toBe(12);
  });
  it("a estratégia rebaixa o modelo que falha e o roteador obedece", () => {
    const t = historico();
    const e = estrategia(t.itens, agora);
    expect(e.ajustesModelo["groq|openai/gpt-oss-120b"]).toBeLessThan(-0.2);
    expect(e.ajustesModelo["openrouter|openai/gpt-oss-120b:free"]).toBeGreaterThan(0);
    const sem = rotear({ papel: "planejar", complexidade: 0.8, provedores: todos });
    const com = rotear({ papel: "planejar", complexidade: 0.8, provedores: todos, ajustes: e.ajustesModelo });
    expect(sem.cadeia[0].perfil.id).toBe("groq|openai/gpt-oss-120b");
    expect(com.cadeia[0].perfil.id).not.toBe("groq|openai/gpt-oss-120b");
    expect(com.cadeia[0].score).toBeGreaterThan(0);
  });
  it("a ferramenta que vem falhando é evitada no plano quando há alternativa, e o plano avisa", () => {
    const e = estrategia(historico().itens, agora);
    expect(e.evitarFerramentas).toEqual(["web.ler"]);
    const a = analisarPedido("Resuma https://pt.wikipedia.org/wiki/Estoicismo e cite as fontes do livro Meditações");
    const normal = planoLocal(a, criarRegistro());
    const evitando = planoLocal(a, criarRegistro(), e.evitarFerramentas);
    expect(normal.tarefas.some((t) => t.ferramenta === "web.ler")).toBe(true);
    expect(evitando.tarefas.some((t) => t.ferramenta === "web.ler")).toBe(false);
    expect(evitando.tarefas.some((t) => t.ferramenta === "biblioteca.buscar")).toBe(true);
    expect(evitando.notas.join(" ")).toMatch(/Evitei web\.ler/);
  });
  it("o veredito do usuário pesa nos modelos que fizeram o trabalho", () => {
    const t = new Traces();
    for (const [run, nota] of [["r1", "ruim"], ["r2", "ruim"], ["r3", "ruim"]] as const) {
      t.registrar({ run, tipo: "resultado", alvo: "pesquisa", ok: true, modelos: ["nvidia|openai/gpt-oss-120b"], t: agora });
      expect(t.avaliar(run, nota, agora)).toBe(true);
    }
    expect(t.avaliar("inexistente", "bom")).toBe(false);
    const e = estrategia(t.itens, agora + 1);
    expect(e.ajustesModelo["nvidia|openai/gpt-oss-120b"]).toBeLessThan(0);
    expect(analisar(t.itens, agora + 1).resultados).toMatchObject({ n: 3, ruins: 3 });
  });
  it("o histórico antigo pesa menos e o armazenamento tem teto e valida o que entra", () => {
    const t = new Traces();
    for (let i = 0; i < 6; i++) t.registrar({ tipo: "modelo", alvo: "x|y", ok: false, erro: "http 500", t: agora - 13 * 86_400_000 });
    for (let i = 0; i < 6; i++) t.registrar({ tipo: "modelo", alvo: "x|y", ok: true, t: agora });
    const s = analisar(t.itens, agora).porAlvo["modelo:x|y"];
    expect(s.taxaFalha).toBe(0.5);
    expect(s.taxaFalhaRecente).toBeLessThan(0.05);
    const cheio = new Traces();
    for (let i = 0; i < 700; i++) cheio.registrar({ tipo: "ferramenta", alvo: "a", ok: true, t: i });
    expect(cheio.itens).toHaveLength(500);
    expect(new Traces([{ lixo: 1 }, { id: "a", t: 1, tipo: "modelo", alvo: "m", ok: true }]).itens).toHaveLength(1);
  });
});
