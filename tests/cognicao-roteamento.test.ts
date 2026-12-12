import { describe, expect, it } from "vitest";
import { afinidadeMedida, lerRegistro, ordenarPorCompetencia, registrar, registrarPlacar, type Registro } from "@/lib/cognicao/competencia";
import { buscarExperiencias, candidatasASkill, lerExperiencia, promover, tocaSeguranca, type Experiencia } from "@/lib/cognicao/experiencias";
import { montarEquipe, ranquear, registrar as registrarAgente, semRedundancia, type Candidato } from "@/lib/cognicao/metricas";
import { ordenarPorTarefa } from "@/lib/modelos";

const GRANDE = { m: "moonshotai/kimi-k2-instruct" };
const MEDIO = { m: "openai/gpt-oss-120b" };
const PEQUENO = { m: "openai/gpt-oss-20b" };
const lista = [PEQUENO, GRANDE, MEDIO];

describe("roteamento por competência medida", () => {
  it("sem medição, a ordem é exatamente a de antes (modelos.ts)", () => {
    for (const t of ["codigo", "matematica", "criativo", "rapido", "longo", "geral"] as const) expect(ordenarPorCompetencia(lista, t, {})).toEqual(ordenarPorTarefa(lista, t));
  });

  it("um modelo menor mas bem medido passa o maior sem medição; poucas amostras não bastam", () => {
    let reg: Registro = {};
    for (let i = 0; i < 40; i++) reg = registrar(reg, MEDIO.m, "matematica", { ok: i < 38 });
    for (let i = 0; i < 40; i++) reg = registrar(reg, GRANDE.m, "matematica", { ok: i < 10 });
    expect(ordenarPorCompetencia(lista, "matematica", reg)[0]).toEqual(MEDIO);
    expect(afinidadeMedida(GRANDE.m, "matematica", reg)).toBeLessThan(afinidadeMedida(GRANDE.m, "matematica", {}));
    // 1 acerto em 1 tentativa quase não mexe
    const pouco = registrar({}, PEQUENO.m, "matematica", { ok: true });
    expect(afinidadeMedida(PEQUENO.m, "matematica", pouco) - afinidadeMedida(PEQUENO.m, "matematica", {})).toBeLessThan(10);
  });

  it("a competência é por tarefa: ser bom em contas não muda a ordem em código", () => {
    let reg: Registro = {};
    for (let i = 0; i < 30; i++) reg = registrar(reg, PEQUENO.m, "matematica", { ok: true });
    expect(ordenarPorCompetencia(lista, "codigo", reg)).toEqual(ordenarPorTarefa(lista, "codigo"));
  });

  it("não deixa entrar modelo que não é de chat, mesmo medido", () => {
    expect(ordenarPorCompetencia([{ m: "nvidia/nv-embed-v1" }, MEDIO], "geral", {})).toEqual([MEDIO]);
  });

  it("lerRegistro descarta o que está fora do formato", () => {
    const r = lerRegistro({ "a/b": { matematica: { ok: 3, n: 5, ms: 0, msN: 0 }, codigo: { ok: 9, n: 2 } }, "x y": { geral: { ok: 1, n: 1 } }, lixo: 5 });
    expect(Object.keys(r)).toEqual(["a/b"]);
    expect(r["a/b"]).toEqual({ matematica: { ok: 3, n: 5, ms: 0, msN: 0 } });
  });

  it("registrarPlacar converte áreas da bateria em tarefas", () => {
    const r = registrarPlacar({}, "m/x", { cálculo: { acertos: 2, total: 3 }, computação: { acertos: 1, total: 1 }, desconhecida: { acertos: 1, total: 1 } });
    expect(r["m/x"]).toEqual({ matematica: { ok: 2, n: 3, ms: 0, msN: 0 }, codigo: { ok: 1, n: 1, ms: 0, msN: 0 } });
  });
});

const exp = (id: string, resultado: "sucesso" | "falha", extra: Partial<Experiencia> = {}): Experiencia => ({ id, problema: "Deploy na Vercel falha com erro de variável de ambiente ausente", contexto: ["vercel", "deploy"], estrategia: "Conferir NVIDIA_API_KEY no painel e refazer o deploy", resultado, condicoes: { rede: "online" }, evidencias: [], quando: "2026-12-12", ...extra });

describe("biblioteca de experiências", () => {
  it("busca a mais parecida e rebaixa a que tem condição incompatível", () => {
    const base = [exp("a", "sucesso"), exp("b", "sucesso", { problema: "Receita de bolo de cenoura", contexto: ["cozinha"] }), exp("c", "sucesso", { condicoes: { rede: "offline" } })];
    const r = buscarExperiencias(base, "O deploy da Vercel falhou: variável de ambiente ausente", { rede: "online" });
    expect(r[0].experiencia.id).toBe("a");
    expect(r.map((x) => x.experiencia.id)).not.toContain("b");
    expect(r.find((x) => x.experiencia.id === "c")!.nota).toBeLessThan(r[0].nota);
  });

  it("só vira candidata a skill com 3 sucessos e nenhuma falha; segurança nunca", () => {
    const tres = [exp("1", "sucesso"), exp("2", "sucesso"), exp("3", "sucesso")];
    expect(candidatasASkill(tres)).toHaveLength(1);
    expect(candidatasASkill(tres.slice(0, 2))).toHaveLength(0);
    expect(candidatasASkill([...tres, exp("4", "falha")])).toHaveLength(0);
    const seg = ["1", "2", "3"].map((i) => exp(i, "sucesso", { problema: "Acesso negado ao repositório", estrategia: "Ampliar acesso do token e mudar a política de segurança" }));
    expect(tocaSeguranca(seg[0])).toBe(true);
    expect(candidatasASkill(seg)).toHaveLength(0);
  });

  it("a promoção exige regressão: sem testes ou com teste reprovado, não promove; versão sobe", () => {
    const c = candidatasASkill([exp("1", "sucesso"), exp("2", "sucesso"), exp("3", "sucesso")])[0];
    expect(promover(c, []).skill).toBeUndefined();
    expect(promover(c, [{ nome: "tem passos", passa: () => false }]).motivo).toMatch(/reprovada na regressão: tem passos/);
    const ok = promover(c, [{ nome: "tem passos", passa: (s) => s.passos.length > 0 }]);
    expect(ok.skill?.versao).toBe(1);
    expect(promover(c, [{ nome: "t", passa: () => true }], ok.skill).skill?.versao).toBe(2);
  });

  it("recusa experiência fora do formato", () => {
    expect(lerExperiencia({ id: "Maiúscula!" })).toBeNull();
    expect(lerExperiencia(exp("ok", "sucesso"))).not.toBeNull();
  });
});

const A = (id: string, esp: string[], custo = 0.2, disponivel = true): Candidato => ({ id, especialidades: esp, disponivel, custo });
describe("métricas por agente e equipe", () => {
  it("o histórico medido supera a especialidade declarada", () => {
    let h = {};
    for (let i = 0; i < 20; i++) h = registrarAgente(h, "novato", "codigo", true);
    for (let i = 0; i < 20; i++) h = registrarAgente(h, "veterano", "codigo", i < 4);
    const r = ranquear([A("veterano", ["codigo"]), A("novato", [])], "codigo", h);
    expect(r[0].id).toBe("novato");
    expect(r[0].fonte).toBe("medida");
  });
  it("indisponível fica de fora; sem histórico a fonte é 'declarada'", () => {
    const r = ranquear([A("a", ["codigo"], 0.2, false), A("b", ["codigo"])], "codigo", {});
    expect(r.map((x) => x.id)).toEqual(["b"]);
    expect(r[0].fonte).toBe("declarada");
  });
  it("equipe: ninguém ocupa dois papéis e o avaliador não é quem executou", () => {
    const eq = montarEquipe([A("a", ["codigo"]), A("b", ["codigo"]), A("c", []), A("d", [])], "codigo", {});
    const ids = Object.values(eq);
    expect(new Set(ids).size).toBe(4);
    expect(eq.avaliador).not.toBe(eq.executor);
  });
  it("equipe pequena deixa papéis vazios em vez de repetir agente", () => {
    const eq = montarEquipe([A("a", ["codigo"]), A("b", [])], "codigo", {});
    expect(eq.avaliador).toBeUndefined();
    expect(eq.planejador).toBeUndefined();
  });
  it("pedidos repetidos não vão a dois agentes", () => {
    const t = [{ pedido: "Resuma o contrato." }, { pedido: "resuma o  contrato" }, { pedido: "Liste as cláusulas" }];
    const r = semRedundancia(t);
    expect(r.unicas).toHaveLength(2);
    expect(r.reaproveita.get(t[1])).toBe(t[0]);
  });
});
