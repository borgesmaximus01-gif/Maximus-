import { describe, expect, it } from "vitest";
import { addTask, conflitos, doDia } from "@/lib/agenda";
import { interpret } from "@/lib/commands";
import { AGENTS } from "@/lib/agents";
import { aplicar, operar } from "@/lib/operacao";
import { concluirOrdem, entregaLocal, inserirOrdem, MODO_DO_AGENTE, novaOrdem, ordensDe, pedidoParaIA, removerOrdem } from "@/lib/ordens";
import { emptyState, parseState } from "@/lib/store";

const D = "2026-12-10"; // quinta-feira

describe("ordens aos agentes", () => {
  it("todo agente tem modo de trabalho e entrega algo para qualquer pedido", () => {
    for (const id of Object.keys(AGENTS)) {
      expect(MODO_DO_AGENTE[id]).toBeDefined();
      const e = entregaLocal(id, "organizar minha semana para estudar inglês", emptyState(), D, 9 * 60);
      expect(e.texto.length).toBeGreaterThan(40);
    }
  });

  it("Concórdia dá horário às tarefas soltas sem criar conflito e protege um bloco de foco", () => {
    let s = addTask(emptyState(), { texto: "Reunião", data: D, hora: "10:00", dur: 60 });
    s = addTask(s, { texto: "Ligar para o banco", data: D, dur: 30 });
    s = addTask(s, { texto: "Pagar contas", data: D, dur: 30 });
    const e = entregaLocal("concordia", "organize meu dia", s, D, 9 * 60);
    expect(e.propostas.filter((p) => p.kind === "mover")).toHaveLength(2);
    expect(e.propostas.some((p) => p.kind === "nova" && p.texto.startsWith("Bloco de foco"))).toBe(true);
    let n = s;
    for (const p of e.propostas) n = aplicar(n, p);
    expect(doDia(n, D).every((t) => t.hora)).toBe(true);
    expect(conflitos(n, D)).toHaveLength(0);
  });

  it("Prime transforma o pedido em missão com primeiro passo, marco e revisão", () => {
    const e = entregaLocal("prime", "passar no concurso do banco", emptyState(), D, 9 * 60);
    expect(e.texto).toContain("Missão");
    expect(e.propostas.map((p) => (p.kind === "nova" ? p.data : ""))).toEqual(["2026-12-11", "2026-12-17", "2026-12-24"]);
  });

  it("Rocky agenda três treinos em dias alternados", () => {
    const e = entregaLocal("rocky", "monte meu treino da semana", emptyState(), D, 9 * 60);
    expect(e.propostas).toHaveLength(3);
    expect(new Set(e.propostas.map((p) => p.data)).size).toBe(3);
  });

  it("ordem fica no estado, sobrevive à validação e muda a atividade do agente", () => {
    const o = novaOrdem("rocky", "  monte meu treino  ", 1000);
    let s = inserirOrdem(emptyState(), o);
    expect(ordensDe(s)[0].pedido).toBe("monte meu treino");
    expect(operar(s, D, 9 * 60).atividades.rocky.status).toBe("trabalhando");
    s = concluirOrdem(s, o.id, { status: "entregue", entrega: "x".repeat(5000), fonte: "local", propostas: [{ kind: "nova", texto: "Treino", data: D }] });
    expect(ordensDe(s)[0].entrega).toHaveLength(4000);
    expect(operar(s, D, 9 * 60).atividades.rocky.tarefa).toMatch(/Entrega pronta/);
    expect(parseState(JSON.parse(JSON.stringify(s)))).not.toBeNull();
    expect(ordensDe(removerOrdem(s, o.id))).toHaveLength(0);
    // no máximo 20 ordens guardadas
    let muitas = emptyState();
    for (let i = 0; i < 25; i++) muitas = inserirOrdem(muitas, novaOrdem("max", `ordem ${i}`));
    expect(ordensDe(muitas)).toHaveLength(20);
  });

  it("o pedido para a IA exige trabalho pronto e leva o nome do agente", () => {
    const t = pedidoParaIA("honor", "revise meu plano");
    expect(t).toContain("Honor");
    expect(t).toContain("trabalho pronto");
  });
});

describe("proatividade do motor", () => {
  it("dá horário a tarefa solta e, à noite, propõe fechar o dia", () => {
    const s = addTask(emptyState(), { texto: "Ler 20 páginas", data: D });
    expect(operar(s, D, 9 * 60).relatorios.some((r) => r.id.startsWith("bloco:") && r.pequeno)).toBe(true);
    const noite = operar(s, D, 22 * 60).relatorios.find((r) => r.id.startsWith("fechar:"));
    expect(noite?.proposta).toMatchObject({ kind: "mover", data: "2026-12-11" });
  });
  it("avisa compromisso depois das 23h e lembra a revisão de domingo", () => {
    const s = addTask(emptyState(), { texto: "Série", data: D, hora: "23:30" });
    expect(operar(s, D, 9 * 60).relatorios.some((r) => r.id.startsWith("sono:") && r.nivel === "alerta")).toBe(true);
    const domingo = new Date(2026, 11, 13, 10);
    expect(operar(emptyState(), "2026-12-13", 600, domingo).relatorios.some((r) => r.id.startsWith("revisao:"))).toBe(true);
    expect(operar(emptyState(), D, 600, new Date(2026, 11, 10, 10)).relatorios.some((r) => r.id.startsWith("revisao:"))).toBe(false);
  });
});

describe("ordem pela barra de comando", () => {
  it("entende vocativo e verbo de mando, preservando acentos do pedido", () => {
    expect(interpret("Rocky, monte meu treino de força para três dias")?.action).toEqual({ kind: "ordem", agente: "rocky", pedido: "monte meu treino de força para três dias" });
    expect(interpret("manda o Prime planejar a missão do concurso!")?.action).toEqual({ kind: "ordem", agente: "prime", pedido: "planejar a missão do concurso" });
    expect(interpret("Concórdia: organize meu dia")?.action).toMatchObject({ kind: "ordem", agente: "concordia", pedido: "organize meu dia" });
    expect(interpret("fala com o Rocky")?.action).toEqual({ kind: "agente", id: "rocky" });
    expect(interpret("Rocky é meu filme favorito")).toBeNull();
  });
});
