import { describe, expect, it } from "vitest";
import { AGENTS } from "@/lib/agents";
import { METODOS_AGENTE } from "@/lib/agentesMetodo";
import { MODES } from "@/lib/modes";
import { MODE_IDS } from "@/lib/security";
import { MODO_DO_AGENTE } from "@/lib/ordens";
import { AGENTE_DA_TAREFA } from "@/lib/fabrica/ia";
import { SECOES, NOME_SECAO } from "@/components/fabrica/tipos";
import { TOOL_IDS, TOOLS } from "@/lib/scenes";
import { MENU } from "@/lib/menu";
import { interpret } from "@/lib/commands";
import { exemplosBase, Roteador } from "@/lib/neural/roteador";
import { passagensDoApp } from "@/lib/neural/corpus";
import { buscar, construirMemoria } from "@/lib/neural/memoria";
import { CANAIS } from "@/lib/fabrica/canais";
import { CURSOS } from "@/lib/aula";

/** O app é feito de módulos escritos em rodadas diferentes. Aqui conferimos que continuam falando a mesma língua. */
describe("harmonia entre módulos", () => {
  it("agentes, métodos e modos andam juntos", () => {
    const ids = Object.keys(AGENTS).sort();
    expect(Object.keys(METODOS_AGENTE).sort()).toEqual(ids);
    expect(Object.keys(MODO_DO_AGENTE).sort()).toEqual(ids);
    for (const m of Object.values(MODO_DO_AGENTE)) expect(MODE_IDS).toContain(m);
  });
  it("tarefas da Fábrica e professores das aulas usam agentes que existem", () => {
    for (const id of Object.values(AGENTE_DA_TAREFA)) expect(AGENTS[id]).toBeDefined();
    for (const c of CURSOS) {
      const prof = (c as { professor?: string }).professor;
      if (prof) expect(AGENTS[prof] ?? Object.values(AGENTS).some((a) => a.name === prof), c.titulo).toBeTruthy();
    }
  });
  it("todo modo tem nome, referências e exemplos de treino do roteador", () => {
    const base = exemplosBase();
    for (const id of MODE_IDS) {
      expect(MODES.find((m) => m.id === id), id).toBeDefined();
      expect(base.filter((e) => e.modo === id).length, id).toBeGreaterThanOrEqual(15);
    }
  });
  it("toda ferramenta tem ficha, está no menu e abre por comando", () => {
    const noMenu = new Set(MENU.flatMap((g) => g.itens.filter((d) => d.tipo === "aba").map((d) => d.id as string)));
    for (const id of TOOL_IDS) {
      expect(TOOLS[id], id).toBeDefined();
      expect(TOOLS[id].funcao.length, id).toBeGreaterThan(20);
      if (id !== "hoje" || noMenu.has("hoje")) expect(noMenu.has(id), `menu: ${id}`).toBe(true);
    }
  });
  it("a Fábrica tem uma seção para cada rótulo, inclusive Canais", () => {
    for (const s of SECOES) expect(NOME_SECAO[s], s).toBeTruthy();
    expect(SECOES).toContain("canais");
  });
  it("comandos de voz levam aos canais dark e de história na Fábrica", () => {
    for (const frase of ["abre o canal dark", "abrir canal de historia", "abre canal sem rosto"]) {
      const r = interpret(frase);
      expect(r, frase).not.toBeNull();
      expect(JSON.stringify(r), frase).toContain("fabrica");
    }
  });
});

describe("memória e roteador depois do novo conhecimento", () => {
  it("o corpus do app agora traz canais e métodos dos agentes", () => {
    const titulos = passagensDoApp().map((p) => p.titulo);
    expect(titulos.some((t) => t.startsWith("Canal dark"))).toBe(true);
    expect(titulos.some((t) => t.startsWith("Canal de história"))).toBe(true);
    for (const a of Object.values(AGENTS)) expect(titulos, a.name).toContain(`Método de ${a.name}`);
    expect(Object.keys(CANAIS)).toEqual(["dark", "historia"]);
  });
  it("a memória acha o conhecimento certo para perguntas sobre os canais", async () => {
    const m = await construirMemoria(passagensDoApp(), { dim: 16, epocas: 3, semente: 7, maxPares: 150_000 });
    const dark = buscar(m, "como fazer um canal dark sem rosto", 5).map((a) => a.passagem.titulo);
    expect(dark.some((t) => t.startsWith("Canal dark")), dark.join(" | ")).toBe(true);
    const hist = buscar(m, "canal de história: fontes primárias e anacronismo", 5).map((a) => a.passagem.titulo);
    expect(hist.some((t) => t.startsWith("Canal de história")), hist.join(" | ")).toBe(true);
  }, 120_000);
  it("treinar de novo com todo o conteúdo mantém a precisão do roteador", async () => {
    const r = new Roteador();
    await r.treinar(40);
    expect(r.rede.acuracia(r.validacao)).toBeGreaterThan(0.65);
    const casos: [string, string][] = [
      ["quero treinar hipertrofia na academia", "treino"], ["como investir meu dinheiro e sair das dívidas", "financas"],
      ["não consigo dormir direito à noite", "sono"], ["me ajude com a ansiedade", "mente"], ["monte meu cronograma de estudos", "estudos"],
    ];
    let ok = 0;
    for (const [t, modo] of casos) if (r.rotear(t).modo === modo) ok++;
    expect(ok).toBeGreaterThanOrEqual(4);
  }, 60_000);
});
