import { describe, expect, it } from "vitest";
import { CANAIS, checarCanal, checklistCanal, ideiasCanal, notaDoCanal, palavrasParaMinutos, roteiroCanal, type TipoCanal } from "@/lib/fabrica/canais";
import { lerProjeto, projetoVazio } from "@/lib/fabrica/projeto";
import { mensagensDaFabrica } from "@/lib/fabrica/ia";

const TIPOS: TipoCanal[] = ["dark", "historia"];

describe("canais dark e de história: playbooks", () => {
  it.each(TIPOS)("%s: playbook completo e pesos da estrutura somam 100", (t) => {
    const c = CANAIS[t];
    expect(c.resumo.length).toBeGreaterThan(80);
    for (const k of ["formatos", "estrutura", "pesquisa", "producao", "riscos", "metricas", "erros"] as const) expect(c[k].length).toBeGreaterThanOrEqual(3);
    expect(c.estrutura.reduce((s, e) => s + e.peso, 0)).toBe(100);
  });
  it("o canal dark ensina que 'dark' é sem rosto e adverte contra conteúdo em massa", () => {
    const txt = JSON.stringify(CANAIS.dark).toLowerCase();
    expect(txt).toContain("sem rosto");
    expect(txt).toMatch(/original|em massa|repetid/);
  });
  it("o canal de história exige fonte primária e separa fato de interpretação", () => {
    const txt = JSON.stringify(CANAIS.historia).toLowerCase();
    expect(txt).toMatch(/fonte primária|fontes primárias/);
    expect(txt).toMatch(/versões|debate|divergem/);
    expect(txt).toMatch(/lenda/);
  });
});

describe("ideias e roteiro", () => {
  it.each(TIPOS)("%s: ideias determinísticas, sem repetição e variam por rodada", (t) => {
    const a = ideiasCanal(t, "Roma antiga", 0, 12);
    expect(a).toEqual(ideiasCanal(t, "Roma antiga", 0, 12));
    expect(new Set(a.map((x) => x.titulo)).size).toBe(a.length);
    expect(a.length).toBeGreaterThanOrEqual(8);
    expect(a.every((x) => x.titulo.includes("Roma antiga") || x.titulo.length > 10)).toBe(true);
    expect(ideiasCanal(t, "Roma antiga", 1, 12)).not.toEqual(a);
  });
  it("tema vazio ou hostil não quebra", () => {
    expect(() => ideiasCanal("dark", "", 0)).not.toThrow();
    expect(() => ideiasCanal("historia", "<script>".repeat(50), 3)).not.toThrow();
  });
  it.each(TIPOS)("%s: o esqueleto traz lacunas [ ] e escala com a duração", (t) => {
    const curto = roteiroCanal(t, "Cruzadas", 3).join("\n");
    const longo = roteiroCanal(t, "Cruzadas", 15).join("\n");
    expect(curto).toMatch(/\[[^\]]+\]/);
    expect(longo.length).toBeGreaterThanOrEqual(curto.length);
  });
  it("150 palavras por minuto, no mínimo 1 minuto", () => {
    expect(palavrasParaMinutos(8)).toBe(1200);
    expect(palavrasParaMinutos(0)).toBe(150);
  });
});

describe("checagem do roteiro", () => {
  it("texto cuidadoso e com fonte tem nota alta", () => {
    const t = "Segundo o diário de bordo, que consta no arquivo nacional, o navio partiu em 1492. Há dúvida sobre a rota; os historiadores divergem. Fonte: arquivo da Marinha.";
    expect(notaDoCanal(checarCanal(t, "historia"))).toBeGreaterThanOrEqual(80);
  });
  it("acusar pessoa real, usar voz por IA e estereótipo são graves", () => {
    const g = checarCanal("Todo mundo sabe que o prefeito João da Silva é um assassino. Vou usar a voz do apresentador famoso clonada por IA. Os ciganos eram todos ladrões.", "dark").filter((a) => a.nivel === "grave");
    expect(g.length).toBeGreaterThanOrEqual(2);
    expect(notaDoCanal(g)).toBeLessThanOrEqual(50);
  });
  it("a acusação é pega com 'é', 'foi' e 'são' (acento no começo da palavra)", () => {
    for (const f of ["O prefeito é um assassino.", "Ele foi culpado do crime.", "Eles são criminosos.", "Ela era a ladra."]) expect(checarCanal(f, "dark").some((a) => a.nivel === "grave"), f).toBe(true);
    expect(checarCanal("Segundo a acusação, ele teria matado; foi condenado em 1990.", "dark").some((a) => a.regra === "Acusação a pessoa real")).toBe(false);
  });
  it("clickbait, absoluto sem prova e citação sem autor geram alertas", () => {
    const a = checarCanal('Você não vai acreditar: ele disse: "o poder corrompe quem o tem" e foi provado que todos os historiadores concordam.', "historia");
    expect(a.length).toBeGreaterThanOrEqual(2);
    expect(a.every((x) => x.regra && x.dica)).toBe(true);
  });
  it("a nota nunca sai do intervalo 0–100 e o checklist existe", () => {
    const muitas = Array.from({ length: 30 }, () => ({ trecho: "x", regra: "r", dica: "d", nivel: "grave" as const }));
    expect(notaDoCanal(muitas)).toBe(0);
    expect(notaDoCanal([])).toBe(100);
    for (const t of TIPOS) expect(checklistCanal(t).length).toBeGreaterThanOrEqual(5);
  });
  it("texto enorme é processado rápido (sem regex catastrófica)", () => {
    const t0 = Date.now();
    checarCanal(("Segundo o historiador, em 1500 aconteceu algo. " + "a".repeat(200) + " ").repeat(600), "historia");
    expect(Date.now() - t0).toBeLessThan(2000);
  });
});

describe("projeto e IA", () => {
  it("o projeto aceita canais e cai para o padrão se estragado", () => {
    expect(projetoVazio().canais.tipo).toBe("historia");
    const p = lerProjeto({ canais: { tipo: "lixo", tema: 5, minutos: 9999, rodada: -3 } });
    expect(["dark", "historia"]).toContain(p.canais.tipo);
    expect(p.canais.minutos).toBeGreaterThanOrEqual(1);
    expect(p.canais.minutos).toBeLessThanOrEqual(20);
    expect(lerProjeto({ canais: { tipo: "dark", tema: "Mistérios", minutos: 10, rodada: 2 } }).canais.tipo).toBe("dark");
  });
  it("o pedido de roteiro de canal de história/dark leva as regras do nicho", () => {
    const base = { tarefa: "roteiro" as const, dados: { tema: "Cleópatra", nicho: "historia" } };
    const msgs = mensagensDaFabrica(base.tarefa, base.dados as never);
    const txt = msgs.map((m) => m.content).join("\n").toLowerCase();
    expect(txt).toMatch(/fonte/);
    expect(txt).toMatch(/como você trabalha/);
  });
});
