import { describe, expect, it } from "vitest";
import { SKILLS, executarPlano, rotear } from "@/lib/skills";
import { construir } from "@/lib/analiseCodigo";
import { criar, type Nota } from "@/lib/notasCerebro";
import { rotinas } from "@/lib/rotinas";

const mem = () => { const m: Record<string, string> = {}; return { getItem: (k: string) => m[k] ?? null, setItem: (k: string, v: string) => void (m[k] = v) }; };
const doc = { id: "d1", nome: "Etica.txt", tipo: "txt" as const, texto: "A virtude da prudência orienta a decisão justa em cada situação concreta.", criado: 1 };

describe("skills nativas", () => {
  it("todas têm gatilho, parâmetros e execução (não são só texto explicativo)", () => {
    expect(new Set(SKILLS.map((s) => s.id)).size).toBe(SKILLS.length);
    for (const s of SKILLS) { expect(s.gatilhos.length).toBeGreaterThan(0); expect(typeof s.executar).toBe("function"); expect(s.descricao.length).toBeGreaterThan(20); }
  });
  it("roteia por intenção e executa de verdade", async () => {
    expect(rotear("quanto é 15% de 2400?")[0].skill.id).toBe("calcular");
    const r = await executarPlano("quanto é 15% de 2400?", { notas: [], docs: [] });
    expect(r.passos[0]).toMatchObject({ skill: "calcular", ok: true });
    expect(r.passos[0].texto).toContain("360");
  });
  it("busca nos documentos e cita o nome do arquivo", async () => {
    const r = await executarPlano("procure nos meus documentos por prudência", { notas: [], docs: [doc] });
    expect(r.passos.find((p) => p.skill === "buscar_documentos")?.texto).toContain("Etica.txt");
  });
  it("combina skills: anota e depois acha a nota", async () => {
    const a = await executarPlano("anote: ideia de estudo sobre jejum e disciplina", { notas: [], docs: [] });
    expect(a.notas).toHaveLength(1);
    const b = await executarPlano("o que anotei sobre jejum", { notas: a.notas, docs: [] });
    expect(b.passos.some((p) => p.skill === "buscar_cerebro" && p.ok)).toBe(true);
  });
  it("cria rotina local; sem horário pede o horário", async () => {
    const ls = mem();
    const ok = await executarPlano("toda manhã às 7h30 me lembre de tomar água", { notas: [], docs: [], ls });
    expect(ok.passos.find((p) => p.skill === "criar_rotina")?.ok).toBe(true);
    expect(rotinas(ls)[0].hora).toBe("07:30");
    const sem = await executarPlano("todo dia me lembre de orar", { notas: [], docs: [], ls });
    expect(sem.passos.find((p) => p.skill === "criar_rotina")?.ok).toBe(false);
  });
  it("impacto de código usa o grafo real do projeto", async () => {
    const g = construir([{ path: "src/a.ts", texto: "export const a=1" }, { path: "src/b.ts", texto: 'import {a} from "./a"' }, { path: "tests/b.test.ts", texto: 'import "@/b"' }]);
    const r = await executarPlano("o que quebra se eu mudar src/a.ts", { notas: [], docs: [], projeto: g });
    expect(r.passos.find((p) => p.skill === "impacto_codigo")?.texto).toMatch(/2 arquivo/);
  });
  it("ação no PC só vira proposta com aprovação; sem motor diz a causa", async () => {
    const com = await executarPlano("liste os arquivos em C:\\Users\\x\\Docs", { notas: [], docs: [], motorAtivo: true });
    expect(com.passos[0].requerAprovacao?.tipo).toBe("pc.listar");
    const sem = await executarPlano("liste os arquivos em C:\\Users\\x\\Docs", { notas: [], docs: [] });
    expect(sem.passos[0]).toMatchObject({ ok: false });
    expect(sem.passos[0].indisponivel).toMatch(/Motor local/);
  });
  it("geração de imagem não finge: diz que não há gerador ligado", async () => {
    const r = await executarPlano("gere uma imagem de um leão dourado", { notas: [], docs: [] });
    expect(r.passos[0]).toMatchObject({ skill: "gerar_imagem", ok: false });
    expect(r.passos[0].indisponivel).toMatch(/ComfyUI|InvokeAI/);
  });
  it("texto sem intenção conhecida não aciona skill nenhuma", () => {
    expect(rotear("bom dia, tudo bem?")).toEqual([]);
    void (criar as unknown as (n: Nota[]) => void);
  });
  it("Math.js entra pelo pedido em linguagem natural: unidade, matriz e trigonometria", async () => {
    const ctx = { notas: [], docs: [] };
    const u = await executarPlano("converta 5 km para m", ctx);
    expect(u.passos.find((x) => x.skill === "calcular_avancado")?.texto).toContain("5000 m");
    const d = await executarPlano("determinante de [1,2;3,4]", ctx);
    expect(d.passos.find((x) => x.skill === "calcular_avancado")?.texto).toContain("-2");
    const ruim = await executarPlano("converta import({a:1}) para m", ctx);
    expect(ruim.passos.find((x) => x.skill === "calcular_avancado")?.ok).toBe(false);
  });
});
