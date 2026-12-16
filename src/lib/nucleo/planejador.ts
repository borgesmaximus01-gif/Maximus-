import { AGENTS, isAgent } from "../agents";
import { z } from "../zod";
import { delegar, type Delegacao } from "./coordenacao";
import { avaliar } from "./calculo";
import type { RegistroFerramentas } from "./ferramentas";
import type { Analise } from "./intencao";
import type { Llm, Msg } from "./llm";
import { TarefaSchema, type Tarefa } from "./tipos";

/**
 * Planejador: transforma o pedido analisado em um grafo de tarefas (quem faz o quê, em que ordem, o que roda em paralelo).
 * Com modelo, o modelo propõe o plano em JSON; o plano passa por validação rígida (ferramentas e agentes que existem, sem ciclos,
 * sem dependência solta, limite de tarefas) e, se estiver ruim, o modelo auxiliar tenta consertá-lo uma vez. Se ainda assim não
 * valer — ou se não houver modelo — entra o plano local, determinístico, montado a partir da análise e da delegação.
 */
export const MAX_TAREFAS = 8;

const TarefaIA = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9_]{0,23}$/),
    titulo: z.string().min(1).max(160),
    tipo: z.enum(["ferramenta", "agente", "sintese"]),
    agente: z.string().max(24).optional(),
    ferramenta: z.string().max(60).optional(),
    args: z.record(z.string().max(40), z.unknown()).optional(),
    depende: z.array(z.string().max(24)).max(8).optional(),
  })
  .strict();
const PlanoIA = z.object({ tarefas: z.array(TarefaIA).min(1).max(MAX_TAREFAS) }).strict();

/** Primeiro objeto JSON do texto (tolera cercas ```json e conversa em volta). */
export function extrairJson(texto: string): unknown | null {
  const t = texto.replace(/```(?:json)?/gi, "");
  const ini = t.indexOf("{");
  if (ini < 0) return null;
  let prof = 0;
  let emTexto = false;
  let esc = false;
  for (let i = ini; i < t.length; i++) {
    const c = t[i];
    if (emTexto) {
      if (esc) esc = false;
      else if (c === "\\") esc = true;
      else if (c === '"') emTexto = false;
    } else if (c === '"') emTexto = true;
    else if (c === "{") prof++;
    else if (c === "}" && --prof === 0) {
      try {
        return JSON.parse(t.slice(ini, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

/** Problemas do plano, em português (vazio = válido). */
export function validarPlano(ts: readonly Tarefa[], registro: RegistroFerramentas): string[] {
  const erros: string[] = [];
  if (!ts.length) return ["o plano está vazio"];
  if (ts.length > MAX_TAREFAS) erros.push(`mais de ${MAX_TAREFAS} tarefas`);
  const ids = new Set<string>();
  for (const t of ts) {
    if (ids.has(t.id)) erros.push(`id repetido: ${t.id}`);
    ids.add(t.id);
  }
  for (const t of ts) {
    if (t.tipo === "ferramenta") {
      if (!t.ferramenta) erros.push(`${t.id}: tarefa de ferramenta sem o nome da ferramenta`);
      else if (!registro.obter(t.ferramenta)) erros.push(`${t.id}: a ferramenta "${t.ferramenta}" não existe`);
      else {
        const f = registro.obter(t.ferramenta)!;
        const p = f.args.safeParse(t.args ?? {});
        if (!p.success) erros.push(`${t.id}: argumentos inválidos para ${t.ferramenta} (${p.error.issues[0]?.path.join(".") || "args"}: ${p.error.issues[0]?.message})`);
      }
    }
    if (t.tipo === "agente" && (!t.agente || !isAgent(t.agente))) erros.push(`${t.id}: o agente "${t.agente ?? ""}" não existe`);
    if (t.tipo === "sintese" && t.depende.length === 0 && ts.length > 1) erros.push(`${t.id}: a síntese precisa depender das outras tarefas`);
    for (const d of t.depende) {
      if (!ids.has(d)) erros.push(`${t.id}: depende de "${d}", que não existe`);
      if (d === t.id) erros.push(`${t.id}: depende de si mesma`);
    }
  }
  // ciclos (Kahn)
  const grau = new Map(ts.map((t) => [t.id, t.depende.filter((d) => ids.has(d) && d !== t.id).length]));
  const fila = ts.filter((t) => grau.get(t.id) === 0).map((t) => t.id);
  let vistos = 0;
  while (fila.length) {
    const id = fila.shift()!;
    vistos++;
    for (const t of ts) if (t.depende.includes(id)) {
      grau.set(t.id, (grau.get(t.id) ?? 0) - 1);
      if (grau.get(t.id) === 0) fila.push(t.id);
    }
  }
  if (vistos < ts.length) erros.push("há dependência circular entre as tarefas");
  return erros;
}

const novaTarefa = (t: Omit<Tarefa, "status" | "tentativas" | "depende"> & { depende?: string[] }): Tarefa => TarefaSchema.parse({ status: "pendente", tentativas: 0, depende: [], ...t });

/** Argumentos que dá para tirar do texto sem adivinhar (ou null se não dá). */
function argsDe(ferramenta: string, a: Analise): Record<string, unknown> | null {
  switch (ferramenta) {
    case "biblioteca.buscar":
      return { pergunta: a.texto.slice(0, 300) };
    case "memoria.buscar":
      return { consulta: a.texto.slice(0, 300) };
    case "web.ler":
      return a.urls[0] ? { url: a.urls[0] } : null;
    case "web.buscar":
      return { q: a.objetivos[0]?.slice(0, 100) || a.texto.slice(0, 100), lang: "pt" };
    case "calculo.avaliar": {
      // a maior sequência que parece conta e que a calculadora aceita
      const cand = [...a.texto.matchAll(/[\d(][\d\s.,+\-*/^()%x×]*[\d)]/g)].map((m) => m[0].trim()).filter((s) => /[+\-*/^x×]/.test(s)).sort((x, y) => y.length - x.length);
      for (const c of cand) {
        try {
          avaliar(c);
          return { expressao: c };
        } catch {
          /* tenta a próxima */
        }
      }
      return null;
    }
    case "arquivos.ler": {
      const m = /[\w./-]+\.(?:md|markdown|txt|json|csv|log)\b/i.exec(a.texto);
      return m ? { caminho: m[0] } : null;
    }
    default:
      return null;
  }
}

export type PlanoPronto = { tarefas: Tarefa[]; origem: "ia" | "local"; notas: string[]; delegacao: Delegacao };

/** Plano local: ferramentas úteis em paralelo → agente líder (e apoio, em paralelo) → conferência → síntese. */
export function planoLocal(a: Analise, registro: RegistroFerramentas, evitar: readonly string[] = [], delegacao = delegar(a.texto)): PlanoPronto {
  const notas: string[] = [];
  const tarefas: Tarefa[] = [];
  const ferr: string[] = [];
  for (const nome of a.ferramentas) {
    if (!registro.obter(nome)) continue;
    if (evitar.includes(nome)) {
      notas.push(`Evitei ${nome}: vem falhando com frequência.`);
      continue;
    }
    const args = argsDe(nome, a);
    if (!args) continue;
    const id = `f_${nome.replace(/[^a-z0-9]+/g, "_")}`.slice(0, 24);
    tarefas.push(novaTarefa({ id, titulo: `Consultar ${nome}`, tipo: "ferramenta", ferramenta: nome, args }));
    ferr.push(id);
  }
  const lider = delegacao.lider;
  const agentes = a.complexidade >= 0.45 || a.multiEtapas ? [lider, ...delegacao.apoio] : [lider];
  const idsAg: string[] = [];
  for (const [i, ag] of agentes.entries()) {
    const id = `a_${ag}`.slice(0, 24);
    tarefas.push(novaTarefa({ id, titulo: i === 0 ? `${AGENTS[ag].name}: ${a.objetivos[0]?.slice(0, 100) ?? "atender o pedido"}` : `${AGENTS[ag].name}: contribuição de ${AGENTS[ag].area.toLowerCase()}`, tipo: "agente", agente: ag, depende: ferr, verificar: i === 0 && a.complexidade >= 0.4 }));
    idsAg.push(id);
  }
  // conferência independente quando o trabalho é grande ou delicado (e o líder já não é o Honor)
  if ((a.complexidade >= 0.65 || a.sensivel.length > 0) && !agentes.includes("honor")) {
    tarefas.push(novaTarefa({ id: "v_honor", titulo: "Honor: conferir o trabalho antes de entregar", tipo: "agente", agente: "honor", depende: idsAg, tolerante: true }));
    idsAg.push("v_honor");
  }
  if (tarefas.length > 1) tarefas.push(novaTarefa({ id: "sintese", titulo: "Consolidar a entrega", tipo: "sintese", depende: tarefas.map((t) => t.id), tolerante: true }));
  return { tarefas, origem: "local", notas, delegacao };
}

const SISTEMA_PLANEJADOR = (registro: RegistroFerramentas, delegacao: Delegacao) =>
  [
    "Você é o planejador do MAXIMUS. Divida o pedido do usuário em tarefas executáveis e responda SOMENTE com um JSON, sem texto em volta:",
    '{"tarefas":[{"id":"snake_case_curto","titulo":"...","tipo":"ferramenta|agente|sintese","agente":"id do agente (tipo agente)","ferramenta":"nome (tipo ferramenta)","args":{...},"depende":["ids"]}]}',
    `Regras: no máximo ${MAX_TAREFAS} tarefas; ids únicos; tarefas independentes NÃO dependem uma da outra (rodam em paralelo); a última deve ser uma "sintese" que depende de todas as demais quando houver mais de uma tarefa; use só as ferramentas e os agentes listados; os args da ferramenta seguem o exemplo; ação irreversível, cara ou com terceiros vira tarefa de agente que PROPÕE (nunca decide); não invente ferramenta.`,
    `Ferramentas:\n${registro.descricoes()}`,
    `Agentes (id: área): ${Object.entries(AGENTS).map(([id, a]) => `${id}: ${a.area}`).join("; ")}`,
    `Sugestão de delegação: líder ${delegacao.lider}${delegacao.apoio.length ? `, apoio ${delegacao.apoio.join(", ")}` : ""}.`,
  ].join("\n");

function paraTarefas(j: unknown): Tarefa[] | string {
  const p = PlanoIA.safeParse(j);
  if (!p.success) return `JSON fora do formato: ${p.error.issues[0]?.path.join(".") || "raiz"} ${p.error.issues[0]?.message}`;
  try {
    return p.data.tarefas.map((t) => novaTarefa({ ...t, depende: t.depende ?? [], tolerante: t.tipo === "sintese" ? true : undefined }));
  } catch (e) {
    return e instanceof Error ? e.message.slice(0, 160) : "tarefa inválida";
  }
}

export async function planejar(a: Analise, registro: RegistroFerramentas, llm: Llm, op: { evitar?: string[]; memoria?: string; run?: string; signal?: AbortSignal } = {}): Promise<PlanoPronto> {
  const evitar = op.evitar ?? [];
  const delegacao = delegar(a.texto);
  const local = () => planoLocal(a, registro, evitar, delegacao);
  if (!llm.ativo || !a.precisaPlano) return local();
  const notas: string[] = [];
  const pedido = `Pedido: ${JSON.stringify(a.texto)}\nObjetivos: ${JSON.stringify(a.objetivos)}\nRestrições: ${JSON.stringify(a.restricoes)}\nSensível: ${JSON.stringify(a.sensivel)}\nFerramentas sugeridas pela análise: ${a.ferramentas.join(", ") || "nenhuma"}${evitar.length ? `\nEvite estas ferramentas (vêm falhando): ${evitar.join(", ")}` : ""}${op.memoria ? `\n${op.memoria}` : ""}`;
  let msgs: Msg[] = [
    { role: "system", content: SISTEMA_PLANEJADOR(registro, delegacao) },
    { role: "user", content: pedido },
  ];
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    try {
      const r = await llm.chamar({ papel: tentativa === 0 ? "planejar" : "classificar", mensagens: msgs, complexidade: a.complexidade, maxTokens: 900, run: op.run }, op.signal);
      const json = extrairJson(r.texto);
      const ts = json === null ? "a resposta não tinha JSON" : paraTarefas(json);
      const erros = typeof ts === "string" ? [ts] : validarPlano(ts, registro);
      const usaEvitada = typeof ts !== "string" && ts.some((t) => t.ferramenta && evitar.includes(t.ferramenta));
      if (usaEvitada) erros.push(`o plano usa ferramenta que vem falhando (${evitar.join(", ")})`);
      if (!erros.length && typeof ts !== "string") return { tarefas: ts, origem: "ia", notas, delegacao };
      notas.push(`Plano do modelo recusado (${erros.slice(0, 2).join("; ")}).`);
      msgs = [...msgs, { role: "assistant", content: r.texto.slice(0, 1500) }, { role: "user", content: `O plano tem problemas: ${erros.join("; ")}. Corrija e responda só com o JSON.` }];
    } catch {
      notas.push("O modelo não conseguiu planejar; usei o plano local.");
      break;
    }
  }
  const l = local();
  return { ...l, notas: [...notas, ...l.notas] };
}
