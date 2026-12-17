import { describe, expect, it } from "vitest";
import { interpret } from "@/lib/commands";

// Quinta-feira, 10/12/2026
const NOW = new Date(2026, 11, 10, 9, 0);
const ia = (t: string) => interpret(t, NOW);
const task = (t: string) => {
  const r = ia(t);
  expect(r?.action.kind, t).toBe("addTask");
  return r!.action as Extract<NonNullable<ReturnType<typeof interpret>>["action"], { kind: "addTask" }>;
};

describe("comandos: tarefas", () => {
  it("amanhã às 15h", () => {
    const a = task("adiciona tarefa ligar para o João amanhã às 15h");
    expect(a).toMatchObject({ texto: "Ligar para o João", data: "2026-12-11", hora: "15:00" });
  });
  it("reunião com data, hora, duração e prioridade", () => {
    const a = task("agende reunião com o time sexta às 14:30 por 1 hora urgente");
    expect(a).toMatchObject({ data: "2026-12-11", hora: "14:30", dur: 60, prio: 1 });
    expect(a.data).toBe("2026-12-11"); // sexta = amanhã (hoje é quinta)
    expect(a.texto.toLowerCase()).toContain("time");
  });
  it("períodos do dia e dia do mês", () => {
    expect(task("anota pagar a conta de luz dia 15 às 9 da noite")).toMatchObject({ data: "2026-12-15", hora: "21:00", texto: "Pagar a conta de luz" });
    expect(task("me lembra de tomar remédio hoje às 8 da manhã")).toMatchObject({ data: "2026-12-10", hora: "08:00" });
    expect(task("cria tarefa estudar 20/12 meio-dia")).toMatchObject({ data: "2026-12-20", hora: "12:00" });
    expect(task("adicione tarefa renovar documento 5 de janeiro")).toMatchObject({ data: "2027-01-05" });
  });
  it("mesmo dia da semana vira a próxima semana; relativo", () => {
    expect(task("adiciona tarefa revisar contrato quinta")).toMatchObject({ data: "2026-12-17" });
    expect(task("adiciona tarefa ligar em 3 dias")).toMatchObject({ data: "2026-12-13" });
    expect(task("adiciona tarefa planejar semana que vem")).toMatchObject({ data: "2026-12-17" });
  });
  it("sem data usa hoje; texto vazio não cria", () => {
    expect(task("adiciona tarefa comprar pão")).toMatchObject({ data: "2026-12-10", texto: "Comprar pão" });
    expect(ia("adiciona tarefa")).toBeNull();
  });
  it("preserva acentos e caixa do texto original", () => {
    expect(task("anota: Reunião de Orçamento amanhã").texto).toBe("Reunião de Orçamento");
  });
  it("prioridade baixa", () => {
    expect(task("adiciona tarefa arrumar gaveta sem pressa")).toMatchObject({ prio: 3 });
  });
});

describe("comandos: outras ações", () => {
  it("meta com área", () => {
    expect(ia("adiciona meta correr 5 km sem parar")?.action).toEqual({ kind: "addGoal", area: "Saúde", texto: "Correr 5 km sem parar" });
  });
  it("abas, modos, agenda", () => {
    expect(ia("abre a biblioteca")?.action).toEqual({ kind: "openTab", tab: "biblioteca" });
    expect(ia("abrir laboratório")?.action).toEqual({ kind: "openTab", tab: "lab" });
    expect(ia("muda para o modo sono")?.action).toEqual({ kind: "setMode", mode: "sono" });
    expect(ia("o que eu tenho amanhã?")?.action).toEqual({ kind: "agenda", data: "2026-12-11" });
    expect(ia("agenda de hoje")?.action).toEqual({ kind: "agenda", data: "2026-12-10" });
  });
  it("timer", () => {
    expect(ia("iniciar foco de 45 minutos")?.action).toEqual({ kind: "timer", min: 45 });
    expect(ia("pomodoro")).toBeNull(); // sem verbo nem número: não presume
    expect(ia("inicia pomodoro")?.action).toEqual({ kind: "timer", min: 25 });
    expect(ia("parar o timer")?.action).toEqual({ kind: "stopTimer" });
  });
  it("pesquisa, livros, aula, agente", () => {
    expect(ia("pesquisa sobre creatina")?.action).toEqual({ kind: "search", q: "creatina" });
    expect(ia("livros sobre hábitos")?.action).toEqual({ kind: "library", q: "hábitos" });
    expect(ia("quero aprender sobre sono")?.action).toEqual({ kind: "aula", q: "sono" });
    expect(ia("fala com o Rocky")?.action).toEqual({ kind: "agente", id: "rocky" });
  });
  it("concluir e apagar", () => {
    expect(ia("conclui ligar para o João")?.action).toEqual({ kind: "doneTask", q: "ligar para o João" });
    expect(ia("apaga tarefa comprar pão")?.action).toEqual({ kind: "removeTask", q: "comprar pão" });
  });
});

describe("comandos: não sequestra a conversa", () => {
  it.each([
    "preciso de ajuda para dormir melhor",
    "tenho que ligar para o médico",
    "como montar um treino de pernas?",
    "estou sem agenda hoje e muito ansioso",
    "agenda cheia, o que faço?",
    "foco em estudar para a prova",
    "quero perder peso",
    "marca de suplemento boa?",
    "/imagem um gato",
    "pesquisa estruturada: creatina funciona?",
  ])("%s", (t) => {
    expect(ia(t)).toBeNull();
  });
});

describe("comandos: regressões", () => {
  it("não come o 'de' do começo de uma palavra (dentista)", () => {
    const a = task("agende dentista amanhã às 14h por 45 minutos");
    expect(a).toMatchObject({ texto: "Dentista", data: "2026-12-11", hora: "14:00", dur: 45 });
  });
  it("mantém 'de' quando é preposição", () => {
    expect(task("adicione tarefa de comprar pão amanhã").texto).toBe("Comprar pão");
  });
});

describe("Estúdio 3D por IA (comando)", () => {
  it.each([
    ["modele uma mesa de jantar", "mesa de jantar"],
    ["gere um modelo 3d de um robô", "robô"],
    ["crie um modelo de uma nave espacial", "nave espacial"],
  ])("%s", (t, desc) => {
    const a = interpret(t)?.action;
    expect(a).toMatchObject({ kind: "estIA" });
    expect((a as { desc: string }).desc).toContain(desc);
  });
  it("não rouba os comandos locais nem a conversa", () => {
    expect(interpret("monte uma casa")?.action.kind).toBe("estCasa");
    expect(interpret("crie um cubo vermelho")?.action.kind).toBe("estAdd");
    expect(interpret("como faço um modelo de negócio")?.action.kind).not.toBe("estIA");
  });
});

describe("comandos do computador (só propõem)", () => {
  it("leia o arquivo / liste a pasta viram ações pc com o caminho original", () => {
    expect(interpret("leia o arquivo src/Main.ts")?.action).toEqual({ kind: "pc", tipo: "ler", caminho: "src/Main.ts" });
    expect(interpret("liste a pasta Docs/Notas")?.action).toEqual({ kind: "pc", tipo: "listar", caminho: "Docs/Notas" });
  });
  it("não existe comando de voz/texto que escreva ou execute no PC", () => {
    for (const f of ["apague o arquivo x", "execute rm -rf /", "escreva no arquivo a.txt oi", "rode o comando npm test"]) expect(interpret(f)?.action.kind).not.toBe("pc");
  });
});
