import { z } from "../zod";

/**
 * Orquestrador do Max: escolhe COMO resolver cada pedido, gastando o mínimo de modelo.
 *   simples        uma resposta direta, modelo leve, sem ferramentas
 *   react          raciocinar e usar ferramentas de leitura (web, páginas, cálculo, repositórios)
 *   codeact        escrever e executar código no ambiente isolado, ver o resultado e corrigir
 *   orquestrador   dividir em subtarefas com dependências, delegar a cada uma (react/codeact/simples) e consolidar
 *   rlm            contexto longo demais para caber: dividir, ler por partes e combinar (map-reduce recursivo, inspirado em RLM)
 *   persistente    pedido que se repete ou dura: vira uma rotina com estado, em vez de uma resposta única
 * A escolha é por regras explícitas e auditáveis (nada de "modelo decide sem explicar"). O motivo sempre acompanha a decisão.
 */
export type Estrategia = "simples" | "react" | "codeact" | "orquestrador" | "rlm" | "persistente";
export type Peso = "leve" | "pesado";
export type Decisao = { estrategia: Estrategia; peso: Peso; motivo: string; passosMax: number };

export const ESTRATEGIAS: Estrategia[] = ["simples", "react", "codeact", "orquestrador", "rlm", "persistente"];
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const RE = {
  recorrente: /\b(todo (dia|mes|ano)|toda (semana|manha|noite|segunda|terca|quarta|quinta|sexta)|todos os dias|a cada \d+ (min|hora|dia)|diariamente|semanalmente|mensalmente|me avise quando|acompanhe|monitore|fique de olho)\b/,
  codigo: /\b(calcul\w*|programa\w*|script|python|codigo|c[oó]digo|algoritmo|simul\w*|planilha|ordene|ordenar|primos|fibonacci|estatistic\w*|media|mediana|desvio|regressao|csv|json|regex|converta|transforme os dados|plot|grafico)\b/,
  ferramenta: /\b(pesquis\w*|busque|procure|na web|na internet|site|pagina|link|url|repositorio|github|npm|wikipedia|noticias?|cotacao|ultimas?)\b|https?:\/\//,
  multi: /(\be\b.{0,40}\b(depois|tamb[eé]m|al[eé]m disso)\b|\b(primeiro|segundo|depois|em seguida|por fim|finalmente)\b|\b(compare|comparar|analise e|pesquise e|crie e|monte .* e (envie|escreva|calcule))\b|^\s*\d+[.)]\s)/,
};

export function escolherEstrategia(pedido: string, o: { contexto?: number; temIA?: boolean; temSandbox?: boolean } = {}): Decisao {
  const p = norm(pedido);
  const ctx = o.contexto ?? 0;
  if (ctx > 24_000) return { estrategia: "rlm", peso: "leve", motivo: `O material tem ${ctx.toLocaleString("pt-BR")} caracteres, mais do que cabe de uma vez: leio por partes e combino.`, passosMax: 12 };
  if (RE.recorrente.test(p)) return { estrategia: "persistente", peso: "leve", motivo: "O pedido descreve algo que se repete ou precisa ser acompanhado: faz mais sentido como rotina com estado do que como resposta única.", passosMax: 1 };
  const partes = pedido.split(/\n|;|\?\s|\.\s(?=[A-ZÁÉÍÓÚ])/).filter((x) => x.trim().length > 12).length;
  const multi = RE.multi.test(p) || partes >= 3 || pedido.length > 600;
  const codigo = RE.codigo.test(p) && o.temSandbox !== false;
  const ferr = RE.ferramenta.test(p);
  if (multi && (codigo || ferr || pedido.length > 600)) return { estrategia: "orquestrador", peso: "pesado", motivo: "O pedido tem várias partes que dependem umas das outras: divido em subtarefas, delego cada uma e consolido.", passosMax: 5 };
  if (codigo && !ferr) return { estrategia: "codeact", peso: "leve", motivo: "É uma tarefa de cálculo ou programação: escrevo o código, executo de verdade no ambiente isolado e confiro o resultado.", passosMax: 4 };
  if (ferr || codigo) return { estrategia: "react", peso: "leve", motivo: "Preciso consultar fontes ou ferramentas antes de responder: uso o agente com ferramentas de leitura.", passosMax: 6 };
  return { estrategia: "simples", peso: pedido.length > 280 ? "pesado" : "leve", motivo: "É uma pergunta direta: respondo de uma vez com o modelo leve, sem gastar ferramentas nem passos.", passosMax: 1 };
}

/* ---------------------------------------------------------------- decomposição */
export const Subtarefa = z.object({
  id: z.string().regex(/^[a-z0-9_-]{1,12}$/),
  titulo: z.string().trim().min(3).max(120),
  pedido: z.string().trim().min(3).max(800),
  depende: z.array(z.string()).max(4).default([]),
  como: z.enum(["simples", "react", "codeact"]).default("simples"),
}).strict();
export type Subtarefa = z.infer<typeof Subtarefa>;
export const Plano = z.object({ subtarefas: z.array(Subtarefa).min(1).max(5) }).strict();

export function extrairJson(t: string): unknown {
  const i = t.indexOf("{");
  const j = t.lastIndexOf("}");
  if (i < 0 || j <= i) return null;
  try { return JSON.parse(t.slice(i, j + 1)); } catch { return null; }
}
/** Valida o plano: ids únicos, dependências que existem, sem ciclos, sem subtarefas repetidas. Devolve em ordem de execução (camadas). */
export function validarPlano(x: unknown): { camadas: Subtarefa[][] } | { erro: string } {
  const p = Plano.safeParse(x);
  if (!p.success) return { erro: "plano fora do formato" };
  const s = p.data.subtarefas;
  const ids = new Set(s.map((t) => t.id));
  if (ids.size !== s.length) return { erro: "ids repetidos" };
  if (new Set(s.map((t) => norm(t.pedido))).size !== s.length) return { erro: "subtarefas repetidas" };
  for (const t of s) for (const d of t.depende) if (!ids.has(d) || d === t.id) return { erro: `dependência inválida em ${t.id}` };
  const feito = new Set<string>();
  const camadas: Subtarefa[][] = [];
  let resto = [...s];
  while (resto.length) {
    const pronta = resto.filter((t) => t.depende.every((d) => feito.has(d)));
    if (!pronta.length) return { erro: "dependências em ciclo" };
    camadas.push(pronta);
    pronta.forEach((t) => feito.add(t.id));
    resto = resto.filter((t) => !feito.has(t.id));
  }
  return { camadas };
}
