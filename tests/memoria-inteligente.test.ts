import { describe, expect, it } from "vitest";
import { gravar, ler, type ItemMemoria, type Entrada } from "@/lib/memoriaMax";
import { comprimir, compararItens, conflitos, extrairDaConversa, extrairEntidades, lembrarDaConversa, paraPromptRecuperado, recuperar, resolverConflito, salvarInteligente } from "@/lib/memoriaInteligente";
import { ChatRequestSchema as ChatRequest } from "@/lib/security";

const e = (p: Partial<Entrada> = {}): Entrada => ({ categoria: "semantica", titulo: "Reunião", texto: "Reunião com a Marina sobre o projeto Atlas na sexta", natureza: "fato", origem: "dono", ...p });
const disco = () => { const d: Record<string, string> = {}; return { getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => void (d[k] = v) }; };
const DIA = 86_400_000;

describe("ligações entre pessoas e projetos", () => {
  it("extrai nomes, projeto e @menção sem pegar início de frase", () => {
    const x = extrairEntidades("Hoje falei com Marina sobre o projeto Atlas e com @joao.");
    expect(x).toEqual(expect.arrayContaining(["Marina", "projeto Atlas", "joao"]));
    expect(x).not.toContain("Hoje");
  });
});

describe("repetição, atualização e contradição", () => {
  it("não duplica o que já está guardado", () => {
    const a = salvarInteligente([], e(), 1000);
    const b = salvarInteligente(a.itens, e(), 2000);
    expect(b.resultado.acao).toBe("repetida");
    expect(b.itens).toHaveLength(1);
    expect(b.itens[0].atualizada).toBe(2000);
  });
  it("atualiza o valor no lugar e devolve o texto anterior", () => {
    const a = salvarInteligente([], e({ titulo: "Meta de corrida", texto: "Meta de corrida: 5 km por semana" }), 1000);
    const b = salvarInteligente(a.itens, e({ titulo: "Meta de corrida", texto: "Meta de corrida: 10 km por semana", origem: "dono" }), 2000);
    expect(b.resultado).toMatchObject({ acao: "atualizada", anterior: "Meta de corrida: 5 km por semana" });
    expect(b.itens).toHaveLength(1);
    expect(b.itens[0].texto).toContain("10 km");
  });
  it("origem automática não reescreve item do dono: vira conflito ou novo", () => {
    const a = salvarInteligente([], e({ titulo: "Dieta", texto: "Eu como carne vermelha" }), 1000);
    const b = salvarInteligente(a.itens, e({ titulo: "Dieta", texto: "Eu não como carne vermelha", origem: "conversa" }), 2000);
    expect(b.resultado.acao).toBe("conflito");
    expect(b.itens).toHaveLength(2);
    const novo = b.itens.find((i) => i.conflitaCom)!;
    expect(novo.natureza).toBe("hipotese");
    expect(conflitos(b.itens)).toHaveLength(1);
    const r = resolverConflito(b.itens, novo.id);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ id: novo.id, natureza: "fato" });
    expect(r[0].conflitaCom).toBeUndefined();
  });
  it("assuntos diferentes ficam separados", () => {
    expect(compararItens({ titulo: "Sono", texto: "Dormir 8 horas" }, { titulo: "Café", texto: "Tomar café sem açúcar" })).toBe("distinto");
  });
});

describe("o que lembrar de uma conversa", () => {
  it("pedido explícito vira fato; pronome pessoal vira pessoal", () => {
    expect(extrairDaConversa("Memorize que a senha do wifi da casa é azul")[0].categoria).toBe("semantica");
    expect(extrairDaConversa("Memorize que meu aniversário é 3 de maio")[0].categoria).toBe("pessoal");
  });
  it("'guarde' sem 'que' ou 'na memória' não é pedido de memória", () => {
    expect(extrairDaConversa("guarde o dinheiro da reserva em um lugar seguro").every((x) => x.origem !== "conversa (pedido do dono)")).toBe(true);
    expect(extrairDaConversa("Guarde na memória que o aluguel vence dia 5")[0]).toMatchObject({ categoria: "semantica", texto: "o aluguel vence dia 5" });
  });
  it("procedimento vira procedural; conversa com substância vira episódica; saudação não vira nada", () => {
    expect(extrairDaConversa("Sempre que eu publicar um vídeo, faça primeiro a revisão das legendas e depois o título")[0].categoria).toBe("procedural");
    expect(extrairDaConversa("Quero montar um plano de estudos de matemática para o mês", "Claro: comece por álgebra.")[0]).toMatchObject({ categoria: "episodica", origem: "conversa" });
    expect(extrairDaConversa("oi")).toEqual([]);
    expect(extrairDaConversa("esqueça isso")).toEqual([]);
  });
});

describe("persistência entre sessões e recuperação antes de responder", () => {
  it("memoriza numa sessão e recupera em outra (armazenamento reaberto)", () => {
    const armazem = disco();
    // sessão 1
    const s1 = lembrarDaConversa([], "Memorize que o fornecedor de camisetas do projeto Atlas é a Malharia Sol", "", 1000);
    expect(gravar(s1.itens, armazem)).toBe(true);
    // sessão 2: nada em memória do processo, só o que foi gravado
    const s2 = ler(armazem);
    const r = recuperar(s2, "Quem é o fornecedor de camisetas do Atlas?", { agora: 5000 });
    expect(r[0].item.texto).toContain("Malharia Sol");
    expect(paraPromptRecuperado(r)[0]).toMatchObject({ fonte: "memoria" });
  });
  it("pessoal só aparece em pergunta pessoal; agente é isolado; expirado some", () => {
    let l: ItemMemoria[] = [];
    l = salvarInteligente(l, e({ categoria: "pessoal", titulo: "Aniversário", texto: "Meu aniversário é 3 de maio" }), 1).itens;
    l = salvarInteligente(l, e({ categoria: "agente", agente: "honor", titulo: "Auditoria", texto: "Auditoria semanal às terças" }), 1).itens;
    l = salvarInteligente(l, e({ titulo: "Promoção", texto: "Promoção de aniversário da loja", expira: 100 }), 1).itens;
    expect(recuperar(l, "quando é o aniversário da loja?", { agora: 200 })).toHaveLength(0);
    expect(recuperar(l, "qual é o meu aniversário?", { agora: 200 })[0].item.categoria).toBe("pessoal");
    expect(recuperar(l, "auditoria semanal", { agora: 200, leitor: "magno" })).toHaveLength(0);
    expect(recuperar(l, "auditoria semanal", { agora: 200, leitor: "honor" })).toHaveLength(1);
  });
  it("'como fazer' prefere procedimento e liga itens pela mesma entidade", () => {
    let l: ItemMemoria[] = [];
    l = salvarInteligente(l, e({ categoria: "procedural", titulo: "Publicar vídeo do canal", texto: "Para publicar vídeo: revisar legendas, depois título, depois miniatura" }), 1).itens;
    l = salvarInteligente(l, e({ titulo: "Canal", texto: "Canal de história com a editora Marina" }), 1).itens;
    l = salvarInteligente(l, e({ titulo: "Contato", texto: "Marina atende às quartas de manhã" }), 1).itens;
    const r = recuperar(l, "como publicar vídeo do canal com a Marina", { agora: 10 });
    expect(r[0].item.categoria).toBe("procedural");
    expect(r.some((x) => x.motivo.includes("ligado"))).toBe(false); // todos já são citados diretamente
    const r2 = recuperar(l, "contato da Marina", { agora: 10 });
    expect(r2.map((x) => x.item.titulo)).toContain("Contato");
  });
  it("o que o chat envia passa no esquema do servidor", () => {
    const l = salvarInteligente([], e(), 1).itens;
    const memoria = paraPromptRecuperado(recuperar(l, "reunião Marina Atlas", { agora: 10 }));
    expect(memoria.length).toBeGreaterThan(0);
    const p = ChatRequest.safeParse({ mode: "treino", messages: [{ role: "user", content: "oi" }], memoria });
    expect(p.success, JSON.stringify(p.error?.issues)).toBe(true);
  });
});

describe("compressão", () => {
  const velhos = (n: number, agora: number): ItemMemoria[] =>
    Array.from({ length: n }, (_, k) => ({ id: `ep${k}`, categoria: "episodica" as const, titulo: `Plano de estudo de álgebra ${k}`, texto: `Pergunta sobre álgebra e equações ${k}`, natureza: "fato" as const, origem: "conversa", criada: agora - 90 * DIA + k, atualizada: agora - 90 * DIA }));
  it("resume episódios automáticos antigos, guarda as fontes e poupa o que é do dono", () => {
    const agora = Date.now();
    const dono: ItemMemoria = { id: "d1", categoria: "episodica", titulo: "Viagem", texto: "Viajei para Lisboa", natureza: "fato", origem: "dono", criada: agora - 90 * DIA, atualizada: agora - 90 * DIA };
    const r = comprimir([...velhos(6, agora), dono], { agora });
    expect(r.resumidos).toBe(6);
    expect(r.resumos).toBe(1);
    expect(r.itens.find((i) => i.id === "d1")).toBeTruthy();
    const resumo = r.itens.find((i) => i.fontes)!;
    expect(resumo.categoria).toBe("semantica");
    expect(resumo.fontes).toHaveLength(6);
    expect(resumo.texto).toMatch(/algebra|álgebra/i);
    expect(r.itens.length).toBe(2);
  });
  it("não comprime o que é recente nem grupos pequenos", () => {
    const agora = Date.now();
    expect(comprimir(velhos(3, agora), { agora }).resumidos).toBe(0);
    expect(comprimir(velhos(6, agora).map((i) => ({ ...i, criada: agora })), { agora }).resumidos).toBe(0);
  });
  it("memória cheia: a conversa nova ainda é guardada comprimindo o antigo", () => {
    const agora = Date.now();
    const cheia = velhos(300, agora);
    const r = lembrarDaConversa(cheia, "Quero um plano de estudos de física para o semestre inteiro", "", agora);
    expect(r.resultados[0].acao).toBe("criada");
    expect(r.itens.length).toBeLessThan(300);
  });
});
