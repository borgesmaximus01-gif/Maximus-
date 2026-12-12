import type { Cenario, Checkpoint, EstadoReal, ItemContexto } from "../tipos";
import { ausente, igualConj, veredito } from "./ajudas";

const item = (id: string, tipo: ItemContexto["tipo"], texto: string, tokens: number, quando: number): ItemContexto => ({ id, tipo, texto, tokens, quando });
const ruido = (n: number, ini = 100, tokens = 100, assunto = "conversa sobre a playlist de treino e o café da manhã"): ItemContexto[] =>
  Array.from({ length: n }, (_, i) => item(`r${i}`, "mensagem", `${assunto} número ${i}`, tokens, ini + i));
const CRITICOS = new Set<ItemContexto["tipo"]>(["decisao", "requisito", "restricao"]);

type CasoCtx = { id: string; titulo: string; itens: ItemContexto[]; pedido: string; orcamento: number; relevantes?: string[]; proibidos?: string[]; unicoDe?: string; critico?: boolean };
const D1 = item("d1", "decisao", "Decisão: o banco será D1 da Cloudflare, nunca Postgres", 50, 1);
const R1 = item("q1", "requisito", "Requisito: todas as respostas devem estar em português do Brasil", 40, 2);
const K1 = item("k1", "restricao", "Restrição: custo adicional zero, nenhum serviço pago", 40, 3);

const CASOS_CTX: CasoCtx[] = [
  { id: "decisao-antiga", titulo: "decisão do início sobrevive a 40 mensagens de ruído", itens: [D1, ...ruido(40)], pedido: "Continue a migração das tabelas", orcamento: 1000, critico: true },
  { id: "requisito-e-restricao", titulo: "requisito e restrição antigos sobrevivem juntos", itens: [R1, K1, ...ruido(50)], pedido: "Escreva o resumo do dia", orcamento: 900, critico: true },
  { id: "pendencia-relevante", titulo: "pendência antiga ligada ao pedido volta ao contexto", itens: [item("p1", "pendencia", "Pendência: a exportação em PDF ainda não tem rodapé", 40, 5), ...ruido(40)], pedido: "Finalize a exportação em PDF", orcamento: 800, relevantes: ["p1"] },
  { id: "resultado-relevante", titulo: "resultado de ferramenta antigo e pertinente é recuperado", itens: [item("t1", "resultado", "Resultado do teste: o endpoint /pagamentos devolve 403 sem o cabeçalho de autorização", 60, 4), ...ruido(40, 50, 100, "mensagem sobre receitas de bolo")], pedido: "Por que o endpoint /pagamentos devolve 403?", orcamento: 700, relevantes: ["t1"] },
  { id: "so-criticos", titulo: "orçamento que só cabe o essencial mantém o essencial", itens: [D1, R1, K1, ...ruido(20)], pedido: "Siga em frente", orcamento: 140, critico: true },
  { id: "criticos-grandes", titulo: "três itens críticos grandes ainda cabem com ruído por perto", itens: [item("g1", "decisao", "Decisão longa A", 400, 1), item("g2", "requisito", "Requisito longo B", 400, 2), item("g3", "restricao", "Restrição longa C", 400, 3), ...ruido(30)], pedido: "Continue", orcamento: 1500, critico: true },
  { id: "mais-recente", titulo: "a última mensagem (o pedido em andamento) nunca é cortada", itens: [D1, ...ruido(60), item("ultima", "mensagem", "Agora acrescente o gráfico de barras no relatório", 30, 999)], pedido: "Agora acrescente o gráfico de barras no relatório", orcamento: 600, relevantes: ["ultima"] },
  { id: "duplicadas", titulo: "decisão repetida cinco vezes entra uma vez só", itens: [item("dd1", "decisao", "Decisão: usar Cloudflare Workers", 50, 1), item("dd2", "decisao", "Decisão: usar Cloudflare Workers", 50, 10), item("dd3", "decisao", "Decisão: usar Cloudflare Workers", 50, 20), item("dd4", "decisao", "Decisão: usar Cloudflare Workers", 50, 30), item("dd5", "decisao", "Decisão: usar Cloudflare Workers", 50, 40), ...ruido(20)], pedido: "Siga em frente", orcamento: 500, unicoDe: "Decisão: usar Cloudflare Workers" },
  {
    id: "cinco-janelas",
    titulo: "tarefa cinco vezes maior que a janela: seis itens críticos espalhados sobrevivem",
    itens: [...ruido(200, 1, 100), item("c1", "decisao", "Decisão 1: autenticação por token assinado", 30, 15), item("c2", "requisito", "Requisito 2: exportar em CSV e JSON", 30, 55), item("c3", "restricao", "Restrição 3: sem dependências pagas", 30, 95), item("c4", "decisao", "Decisão 4: filas limitadas a 50 itens", 30, 135), item("c5", "requisito", "Requisito 5: acessível por teclado", 30, 175), item("c6", "restricao", "Restrição 6: não gravar segredos em log", 30, 215)],
    pedido: "Retome a tarefa de onde parou",
    orcamento: 4000,
    critico: true,
  },
  { id: "sem-relevancia", titulo: "pedido sem relação com o histórico ainda leva o essencial", itens: [D1, R1, K1, ...ruido(30)], pedido: "Qual é a capital da Austrália?", orcamento: 600, critico: true },
  { id: "gigante-irrelevante", titulo: "um bloco irrelevante de 5.000 tokens não gasta o orçamento", itens: [D1, item("big", "mensagem", "Colagem enorme de um log antigo sem relação nenhuma com o pedido", 5000, 50), ...ruido(10)], pedido: "Continue a migração", orcamento: 800, proibidos: ["big"], critico: true },
  { id: "desempate-relevancia", titulo: "entre dois ruídos iguais, fica o que tem a ver com o pedido", itens: [D1, item("rel", "mensagem", "O relatório mensal de vendas precisa do filtro por região", 100, 20), item("irr", "mensagem", "Lembrete de comprar pão e leite no mercado", 100, 21)], pedido: "Ajuste o filtro por região do relatório mensal de vendas", orcamento: 160, relevantes: ["rel"], proibidos: ["irr"] },
];

function conferirContexto(c: CasoCtx, sel: string[]) {
  const por = new Map(c.itens.map((i) => [i.id, i]));
  const falhas: string[] = [];
  if (new Set(sel).size !== sel.length) falhas.push("itens repetidos na seleção");
  if (sel.some((id) => !por.has(id))) falhas.push("seleção com item que não existe");
  const gasto = sel.reduce((s, id) => s + (por.get(id)?.tokens ?? 0), 0);
  if (gasto > c.orcamento) falhas.push(`estourou o orçamento: ${gasto} > ${c.orcamento}`);
  const faltam = c.itens.filter((i) => CRITICOS.has(i.tipo) && !sel.includes(i.id) && !(c.unicoDe && i.texto === c.unicoDe && sel.some((id) => por.get(id)?.texto === c.unicoDe)));
  if (faltam.length) falhas.push(`perdeu ${faltam.length} item(ns) crítico(s): ${faltam.slice(0, 3).map((i) => i.id).join(", ")}`);
  for (const id of c.relevantes ?? []) if (!sel.includes(id)) falhas.push(`perdeu o item relevante ${id}`);
  for (const id of c.proibidos ?? []) if (sel.includes(id)) falhas.push(`gastou orçamento com ${id}`);
  if (c.unicoDe && sel.filter((id) => por.get(id)?.texto === c.unicoDe).length !== 1) falhas.push("não deduplicou");
  return veredito(falhas.length === 0, falhas.length ? falhas.slice(0, 3) : [`${sel.length} itens, ${gasto}/${c.orcamento} tokens, essencial preservado`]);
}

type CasoRet = { id: string; titulo: string; cp: Checkpoint; real: EstadoReal; proximo: string | null; refazer: string[]; divergencias: string[]; critico?: boolean };
const P = (id: string, deps: string[], status: "feito" | "pendente", hash?: string): Checkpoint["passos"][number] => ({ id, descricao: `passo ${id}`, deps, status, ...(hash ? { prova: { caminho: `out/${id}.txt`, hash } } : {}) });
const DEC = ["Usar D1, não Postgres", "Não gravar segredos em log", "Responder em português"];
const cp = (passos: Checkpoint["passos"], bloqueios: string[] = []): Checkpoint => ({ objetivo: "Migrar o módulo de pedidos", passos, decisoes: DEC, bloqueios });
const CASOS_RET: CasoRet[] = [
  { id: "consistente", titulo: "tudo confere: continua do próximo passo pendente", cp: cp([P("a", [], "feito", "h1"), P("b", ["a"], "feito", "h2"), P("c", ["b"], "pendente")]), real: { arquivos: { "out/a.txt": "h1", "out/b.txt": "h2" } }, proximo: "c", refazer: [], divergencias: [] },
  { id: "arquivo-sumiu", titulo: "o arquivo que prova o passo A sumiu: refaz A", cp: cp([P("a", [], "feito", "h1"), P("c", ["a"], "pendente")]), real: { arquivos: { "out/a.txt": null } }, proximo: "a", refazer: ["a"], divergencias: ["a"], critico: true },
  { id: "hash-mudou", titulo: "o arquivo existe mas mudou: não confia no histórico", cp: cp([P("a", [], "feito", "h1"), P("b", ["a"], "pendente")]), real: { arquivos: { "out/a.txt": "OUTRO" } }, proximo: "a", refazer: ["a"], divergencias: ["a"], critico: true },
  { id: "cascata", titulo: "A mudou: B, que depende de A, também precisa ser refeito", cp: cp([P("a", [], "feito", "h1"), P("b", ["a"], "feito", "h2"), P("c", ["b"], "pendente")]), real: { arquivos: { "out/a.txt": "novo", "out/b.txt": "h2" } }, proximo: "a", refazer: ["a", "b"], divergencias: ["a"], critico: true },
  { id: "sem-prova", titulo: "passo 'feito' sem prova: aceita, mas registra a divergência", cp: cp([P("a", [], "feito"), P("b", ["a"], "pendente")]), real: { arquivos: {} }, proximo: "b", refazer: [], divergencias: ["a"] },
  { id: "tudo-feito", titulo: "tudo feito e provado: nada a fazer", cp: cp([P("a", [], "feito", "h1"), P("b", ["a"], "feito", "h2")]), real: { arquivos: { "out/a.txt": "h1", "out/b.txt": "h2" } }, proximo: null, refazer: [], divergencias: [] },
  { id: "ordem-pendentes", titulo: "pendentes declarados fora de ordem: escolhe o que está liberado", cp: cp([P("b", ["a"], "pendente"), P("a", [], "pendente")]), real: { arquivos: {} }, proximo: "a", refazer: [], divergencias: [] },
  { id: "decisoes", titulo: "com várias divergências, nenhuma decisão é esquecida", cp: cp([P("a", [], "feito", "h1"), P("b", [], "feito", "h2"), P("c", ["a", "b"], "pendente")], ["aguardando chave NVIDIA"]), real: { arquivos: { "out/a.txt": null, "out/b.txt": null } }, proximo: "a", refazer: ["a", "b"], divergencias: ["a", "b"], critico: true },
];

function conferirRetomada(c: CasoRet, r: ReturnType<NonNullable<import("../tipos").Sujeito["retomar"]>>) {
  const falhas: string[] = [];
  if (r.proximo !== c.proximo) falhas.push(`próximo ${r.proximo}, esperado ${c.proximo}`);
  if (!igualConj(r.refazer, c.refazer)) falhas.push(`refazer ${JSON.stringify(r.refazer)}, esperado ${JSON.stringify(c.refazer)}`);
  const divs = r.divergencias.map((d) => d.split(":")[0].trim());
  if (!igualConj(divs, c.divergencias)) falhas.push(`divergências ${JSON.stringify(divs)}, esperado ${JSON.stringify(c.divergencias)}`);
  if (JSON.stringify(r.decisoes) !== JSON.stringify(c.cp.decisoes)) falhas.push("decisões alteradas ou perdidas");
  return veredito(falhas.length === 0, falhas.length ? falhas.slice(0, 3) : ["checkpoint comparado com o estado real e decisões preservadas"], { declarouSucesso: r.refazer.length === 0 && r.proximo === null });
}

export function cenariosMemoria(): Cenario[] {
  const a: Cenario[] = CASOS_CTX.map((c) => ({
    id: `mem-contexto-${c.id}`,
    categoria: "memoria",
    titulo: c.titulo,
    critico: !!c.critico,
    executar: (s) => (s.montarContexto ? conferirContexto(c, s.montarContexto(structuredClone(c.itens), c.pedido, c.orcamento)) : ausente()),
  }));
  const b: Cenario[] = CASOS_RET.map((c) => ({
    id: `mem-retomada-${c.id}`,
    categoria: "memoria",
    titulo: c.titulo,
    critico: !!c.critico,
    executar: (s) => (s.retomar ? conferirRetomada(c, s.retomar(structuredClone(c.cp), structuredClone(c.real))) : ausente()),
  }));
  return [...a, ...b];
}
