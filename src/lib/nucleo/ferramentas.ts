import { z } from "../zod";
import type { BibliotecaImperio, Fonte } from "./bibliotecaImperio";
import { LIMITE_ARQUIVO, apagar, escrever, ler, listar } from "./arquivos";
import { avaliar } from "./calculo";
import type { Memoria } from "./memoria";
import { BuscaQuery, mapearWikipedia, wikiUrl } from "../web/busca";
import { lerPagina, type OpcoesLeitor } from "../web/leitor";

/**
 * Ferramentas do agente. Cada uma declara o RISCO e valida os argumentos com um schema: o agente (ou o modelo) nunca
 * executa nada que não esteja aqui, e o que é arriscado só roda depois de aprovação do usuário.
 *   leitura  — só lê (biblioteca, memória, cálculo, página pública, arquivo da pasta liberada): roda direto;
 *   escrita  — muda algo reversível no ambiente do usuário (memória, arquivo novo): pede aprovação, salvo autonomia "agir";
 *   externa  — afeta ou consulta serviço de terceiros por conta do usuário (MCP, e-mail...): sempre pede aprovação;
 *   custo    — gasta dinheiro (imagem, vídeo, API paga): sempre pede aprovação;
 *   sensivel — irreversível ou delicado (apagar, enviar, publicar): sempre pede aprovação, a cada vez.
 */
export type Risco = "leitura" | "escrita" | "externa" | "custo" | "sensivel";
export type Autonomia = "sugerir" | "agir";

export type ResultadoFerramenta = { texto: string; dados?: unknown; fontes?: Fonte[] };
export type CtxFerramenta = {
  memoria: Memoria;
  biblioteca: BibliotecaImperio;
  /** pasta liberada para arquivos (MAXIMUS_ARQUIVOS_DIR) */
  arquivosRaiz?: string;
  agora: number;
  signal?: AbortSignal;
  /** opções do leitor da web (os testes liberam o laço local; as rotas nunca) */
  leitor?: OpcoesLeitor;
  fetchImpl?: typeof fetch;
};

export type Ferramenta<A = unknown> = {
  nome: string;
  descricao: string;
  risco: Risco;
  args: z.ZodType<A>;
  /** exemplo curto de argumentos, mostrado ao modelo que planeja */
  exemplo?: string;
  timeoutMs?: number;
  executar: (a: A, c: CtxFerramenta) => Promise<ResultadoFerramenta>;
};

export class ErroFerramenta extends Error {
  constructor(
    msg: string,
    /** vale tentar de novo? (rede e limite sim; argumento errado e recusa de segurança não) */
    readonly tentarDeNovo = false,
  ) {
    super(msg);
  }
}

export function politica(f: Pick<Ferramenta, "risco">, autonomia: Autonomia): { exigeAprovacao: boolean; motivo: string } {
  switch (f.risco) {
    case "leitura":
      return { exigeAprovacao: false, motivo: "" };
    case "escrita":
      return autonomia === "agir" ? { exigeAprovacao: false, motivo: "" } : { exigeAprovacao: true, motivo: "altera algo no seu ambiente" };
    case "externa":
      return { exigeAprovacao: true, motivo: "usa um serviço externo em seu nome" };
    case "custo":
      return { exigeAprovacao: true, motivo: "pode gerar custo" };
    case "sensivel":
      return { exigeAprovacao: true, motivo: "é irreversível ou sensível" };
  }
}

export class RegistroFerramentas {
  private m = new Map<string, Ferramenta<never>>();
  registrar<A>(f: Ferramenta<A>): this {
    if (!/^[a-z][a-z0-9_.-]{1,59}$/.test(f.nome)) throw new Error(`Nome de ferramenta inválido: ${f.nome}`);
    this.m.set(f.nome, f as unknown as Ferramenta<never>);
    return this;
  }
  obter(nome: string): Ferramenta | undefined {
    return this.m.get(nome) as unknown as Ferramenta | undefined;
  }
  listar(): Ferramenta[] {
    return [...this.m.values()] as unknown as Ferramenta[];
  }
  /** Catálogo em texto para o planejador (nome, risco, descrição, exemplo). */
  descricoes(): string {
    return this.listar()
      .map((f) => `- ${f.nome} [${f.risco}]: ${f.descricao}${f.exemplo ? ` Ex.: ${f.exemplo}` : ""}`)
      .join("\n");
  }
}

/** Valida os argumentos e executa com prazo. Lança ErroFerramenta com a causa em português. */
export async function executarFerramenta(f: Ferramenta, bruto: unknown, c: CtxFerramenta): Promise<ResultadoFerramenta> {
  const p = f.args.safeParse(bruto ?? {});
  if (!p.success) throw new ErroFerramenta(`Argumentos inválidos para ${f.nome}: ${p.error.issues.slice(0, 2).map((i) => `${i.path.join(".") || "args"} ${i.message}`).join("; ")}`);
  const ctrl = new AbortController();
  const fora = setTimeout(() => ctrl.abort(), f.timeoutMs ?? 15_000);
  const parar = () => ctrl.abort();
  c.signal?.addEventListener("abort", parar, { once: true });
  try {
    const r = await Promise.race([
      f.executar(p.data, { ...c, signal: ctrl.signal }),
      new Promise<never>((_, rej) => ctrl.signal.addEventListener("abort", () => rej(new ErroFerramenta(`${f.nome} demorou demais.`, true)), { once: true })),
    ]);
    return { ...r, texto: r.texto.slice(0, 8000) };
  } catch (e) {
    if (e instanceof ErroFerramenta) throw e;
    throw new ErroFerramenta(e instanceof Error ? e.message.slice(0, 200) : "falha desconhecida", true);
  } finally {
    clearTimeout(fora);
    c.signal?.removeEventListener("abort", parar);
  }
}

/* ---------------------------------------------------------------------------------------------- as ferramentas */
const mensagemDeArquivo = (e: unknown) => new ErroFerramenta(e instanceof Error ? e.message : "falha ao acessar o arquivo");
const exigeRaiz = (c: CtxFerramenta) => {
  if (!c.arquivosRaiz) throw new ErroFerramenta("O acesso a arquivos não está ligado neste servidor (MAXIMUS_ARQUIVOS_DIR).");
  return c.arquivosRaiz;
};

export const FERRAMENTAS_PADRAO: Ferramenta[] = [
  {
    nome: "biblioteca.buscar",
    descricao: "Procura na Biblioteca Império (obras, clássicos, aulas, métodos) e devolve trechos com a fonte numerada.",
    risco: "leitura",
    args: z.object({ pergunta: z.string().min(2).max(300), k: z.number().int().min(1).max(8).optional() }).strict() as z.ZodType<{ pergunta: string; k?: number }>,
    exemplo: '{"pergunta":"virtude da prudência"}',
    executar: async (a, c) => {
      const fontes = c.biblioteca.consultar(a.pergunta, a.k ?? 4);
      if (!fontes.length) return { texto: "Nada na Biblioteca Império sustenta isso: sem fonte, não afirmo.", fontes: [] };
      return { texto: fontes.map((f) => `[${f.n}] ${f.titulo}${f.autor ? ` (${f.autor})` : ""}: ${f.trecho}`).join("\n"), fontes };
    },
  } satisfies Ferramenta<{ pergunta: string; k?: number }> as Ferramenta,
  {
    nome: "memoria.buscar",
    descricao: "Procura na memória do usuário (preferências, fatos, procedimentos, episódios).",
    risco: "leitura",
    args: z.object({ consulta: z.string().min(2).max(300), k: z.number().int().min(1).max(10).optional() }).strict() as z.ZodType<{ consulta: string; k?: number }>,
    exemplo: '{"consulta":"como o usuário gosta de treinar"}',
    executar: async (a, c) => {
      const r = c.memoria.buscar(a.consulta, { k: a.k ?? 5, agora: c.agora });
      return { texto: r.length ? r.map((x) => `(${x.item.tipo}) ${x.item.texto}`).join("\n") : "Nada na memória sobre isso.", dados: r.map((x) => x.item.id) };
    },
  } satisfies Ferramenta<{ consulta: string; k?: number }> as Ferramenta,
  {
    nome: "memoria.salvar",
    descricao: "Guarda na memória um fato, procedimento ou preferência (nunca senhas, chaves ou documentos).",
    risco: "escrita",
    args: z
      .object({ tipo: z.enum(["semantica", "procedimento", "preferencia", "episodica"]), texto: z.string().min(3).max(500), titulo: z.string().max(80).optional(), chave: z.string().max(40).optional(), passos: z.array(z.string().max(160)).max(12).optional() })
      .strict() as z.ZodType<{ tipo: "semantica" | "procedimento" | "preferencia" | "episodica"; texto: string; titulo?: string; chave?: string; passos?: string[] }>,
    exemplo: '{"tipo":"preferencia","texto":"Prefere respostas curtas","chave":"estilo"}',
    executar: async (a, c) => {
      const r = c.memoria.lembrar({ tipo: a.tipo, texto: a.texto, titulo: a.titulo, chave: a.chave, passos: a.passos }, c.agora);
      if ("recusado" in r) throw new ErroFerramenta(`Não guardei: ${r.recusado}.`);
      return { texto: `Memória ${r.acao}: ${r.item.texto}`, dados: r.item.id };
    },
  } satisfies Ferramenta<{ tipo: "semantica" | "procedimento" | "preferencia" | "episodica"; texto: string; titulo?: string; chave?: string; passos?: string[] }> as Ferramenta,
  {
    nome: "calculo.avaliar",
    descricao: "Calcula uma expressão com exatidão (+ - * / ^ %, parênteses, sqrt, round, min, max...). Use para qualquer conta. Para desconto, escreva 100*(1-0.15); 15% sozinho vale 0,15.",
    risco: "leitura",
    args: z.object({ expressao: z.string().min(1).max(200) }).strict() as z.ZodType<{ expressao: string }>,
    exemplo: '{"expressao":"(1250*12)/365"}',
    executar: async (a) => {
      try {
        const v = avaliar(a.expressao);
        return { texto: `${a.expressao} = ${v}`, dados: v };
      } catch (e) {
        throw new ErroFerramenta(e instanceof Error ? e.message : "conta inválida");
      }
    },
  } satisfies Ferramenta<{ expressao: string }> as Ferramenta,
  {
    nome: "web.ler",
    descricao: "Lê uma página pública da web e devolve só o texto. Só internet pública (sem rede interna).",
    risco: "leitura",
    args: z.object({ url: z.string().min(4).max(2000) }).strict() as z.ZodType<{ url: string }>,
    exemplo: '{"url":"https://pt.wikipedia.org/wiki/Estoicismo"}',
    timeoutMs: 20_000,
    executar: async (a, c) => {
      try {
        const pg = await lerPagina(a.url, { tempoMs: 12_000, ...(c.leitor ?? {}) });
        return { texto: `${pg.titulo}\n${pg.texto.slice(0, 6000)}`, dados: { url: pg.url, titulo: pg.titulo } };
      } catch (e) {
        const status = (e as { status?: number }).status ?? 502;
        throw new ErroFerramenta(e instanceof Error ? e.message : "não consegui ler a página", status >= 500);
      }
    },
  } satisfies Ferramenta<{ url: string }> as Ferramenta,
  {
    nome: "web.buscar",
    descricao: "Busca um assunto na Wikipédia (pt ou en) e devolve títulos, trechos e endereços. Para ler uma página, use web.ler.",
    risco: "leitura",
    args: z.object({ q: BuscaQuery.shape.q, lang: BuscaQuery.shape.lang.optional() }).strict() as z.ZodType<{ q: string; lang?: "pt" | "en" }>,
    exemplo: '{"q":"Marco Aurélio","lang":"pt"}',
    timeoutMs: 12_000,
    executar: async (a, c) => {
      const lang = a.lang ?? "pt";
      const f = c.fetchImpl ?? fetch;
      const res = await f(wikiUrl(lang, a.q), { signal: c.signal, redirect: "error", headers: { Accept: "application/json", "User-Agent": "maximus-agente/1.0 (assistente pessoal)" } }).catch(() => {
        throw new ErroFerramenta("Não consegui falar com a Wikipédia agora.", true);
      });
      if (!res.ok) throw new ErroFerramenta(`A Wikipédia respondeu ${res.status}.`, res.status >= 500 || res.status === 429);
      const texto = await res.text();
      if (texto.length > 600_000) throw new ErroFerramenta("Resposta grande demais.");
      const r = mapearWikipedia(JSON.parse(texto), lang);
      return { texto: r.length ? r.map((x) => `${x.titulo}: ${x.trecho} (${x.url})`).join("\n") : "Nada encontrado.", dados: r };
    },
  } satisfies Ferramenta<{ q: string; lang?: "pt" | "en" }> as Ferramenta,
  {
    nome: "arquivos.listar",
    descricao: "Lista uma pasta dentro da pasta liberada pelo dono do servidor.",
    risco: "leitura",
    args: z.object({ caminho: z.string().max(300).optional() }).strict() as z.ZodType<{ caminho?: string }>,
    exemplo: '{"caminho":"notas"}',
    executar: async (a, c) => {
      try {
        const itens = await listar(exigeRaiz(c), a.caminho ?? "");
        return { texto: itens.length ? itens.map((i) => `${i.pasta ? "[pasta] " : ""}${i.nome}${i.pasta ? "" : ` (${i.tamanho} bytes)`}`).join("\n") : "Pasta vazia.", dados: itens };
      } catch (e) {
        throw e instanceof ErroFerramenta ? e : mensagemDeArquivo(e);
      }
    },
  } satisfies Ferramenta<{ caminho?: string }> as Ferramenta,
  {
    nome: "arquivos.ler",
    descricao: `Lê um arquivo de texto (md, txt, json, csv, log; até ${LIMITE_ARQUIVO / 1000} KB) da pasta liberada.`,
    risco: "leitura",
    args: z.object({ caminho: z.string().min(1).max(300) }).strict() as z.ZodType<{ caminho: string }>,
    exemplo: '{"caminho":"notas/plano.md"}',
    executar: async (a, c) => {
      try {
        return { texto: await ler(exigeRaiz(c), a.caminho) };
      } catch (e) {
        throw e instanceof ErroFerramenta ? e : mensagemDeArquivo(e);
      }
    },
  } satisfies Ferramenta<{ caminho: string }> as Ferramenta,
  {
    nome: "arquivos.escrever",
    descricao: "Cria um arquivo de texto na pasta liberada. Não sobrescreve um arquivo existente sem `sobrescrever: true`.",
    risco: "escrita",
    args: z.object({ caminho: z.string().min(1).max(300), conteudo: z.string().max(LIMITE_ARQUIVO), sobrescrever: z.boolean().optional() }).strict() as z.ZodType<{ caminho: string; conteudo: string; sobrescrever?: boolean }>,
    exemplo: '{"caminho":"saidas/resumo.md","conteudo":"# Resumo"}',
    executar: async (a, c) => {
      try {
        const r = await escrever(exigeRaiz(c), a.caminho, a.conteudo, a.sobrescrever === true);
        return { texto: `${r.criado ? "Criei" : "Sobrescrevi"} ${a.caminho} (${r.bytes} bytes).` };
      } catch (e) {
        throw e instanceof ErroFerramenta ? e : mensagemDeArquivo(e);
      }
    },
  } satisfies Ferramenta<{ caminho: string; conteudo: string; sobrescrever?: boolean }> as Ferramenta,
  {
    nome: "arquivos.apagar",
    descricao: "Apaga um arquivo de texto da pasta liberada. Irreversível: sempre pede aprovação.",
    risco: "sensivel",
    args: z.object({ caminho: z.string().min(1).max(300) }).strict() as z.ZodType<{ caminho: string }>,
    exemplo: '{"caminho":"saidas/rascunho.md"}',
    executar: async (a, c) => {
      try {
        await apagar(exigeRaiz(c), a.caminho);
        return { texto: `Apaguei ${a.caminho}.` };
      } catch (e) {
        throw e instanceof ErroFerramenta ? e : mensagemDeArquivo(e);
      }
    },
  } satisfies Ferramenta<{ caminho: string }> as Ferramenta,
];

export function criarRegistro(extras: Ferramenta[] = []): RegistroFerramentas {
  const r = new RegistroFerramentas();
  for (const f of FERRAMENTAS_PADRAO) r.registrar(f);
  for (const f of extras) r.registrar(f);
  return r;
}
