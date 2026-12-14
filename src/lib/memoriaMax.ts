import { z } from "zod";

/**
 * Memória estruturada do Max (Estatuto §9, B-10). Diferente do índice de documentos (neural/memoria.ts), aqui ficam
 * fatos e registros que o dono pode ler, corrigir e apagar. Cada item diz de onde veio e se é fato ou hipótese.
 * Categorias: episodica (o que aconteceu), semantica (conhecimento), procedural (como executar tarefas), pessoal (sobre o dono), operacional (como trabalhar),
 * agente (memória individual de um agente: só aparece para ele). Itens expiram quando têm prazo.
 * Fica neste aparelho (localStorage), com teto de tamanho.
 */
export const CATEGORIAS = ["episodica", "semantica", "procedural", "pessoal", "operacional", "agente"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export const ItemMemoria = z.object({
  id: z.string().max(40),
  categoria: z.enum(CATEGORIAS),
  /** dono do item quando categoria = agente */
  agente: z.string().max(20).optional(),
  titulo: z.string().min(1).max(80),
  texto: z.string().min(1).max(800),
  /** fato confirmado ou hipótese; hipótese nunca é apresentada como certeza */
  natureza: z.enum(["fato", "hipotese"]),
  /** de onde veio: "dono", "conversa", "documento: nome", "agente: id"… */
  origem: z.string().min(1).max(80),
  criada: z.number().int().min(0),
  atualizada: z.number().int().min(0),
  /** instante em que deixa de valer; ausente = não expira */
  expira: z.number().int().min(0).optional(),
  /** pessoas, projetos e compromissos citados (ligam itens entre si; ver memoriaInteligente.ts) */
  entidades: z.array(z.string().min(1).max(40)).max(8).optional(),
  /** ids dos itens que este resumiu (compressão) */
  fontes: z.array(z.string().max(40)).max(60).optional(),
  /** item com o qual este pode se contradizer; o dono decide qual vale */
  conflitaCom: z.string().max(40).optional(),
}).strict().refine((i) => i.categoria !== "agente" || !!i.agente, { message: "memória de agente precisa do agente" });
export type ItemMemoria = z.infer<typeof ItemMemoria>;

export const CHAVE = "maximus.memoria.v1";
export const LIMITE_ITENS = 300;

export type Entrada = Omit<ItemMemoria, "id" | "criada" | "atualizada"> & { id?: string };

const novoId = () => (globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)).slice(0, 36);
export const vivo = (i: ItemMemoria, agora: number) => i.expira === undefined || i.expira > agora;

export function ler(armazem: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): ItemMemoria[] {
  try {
    const bruto = armazem?.getItem(CHAVE);
    if (!bruto) return [];
    const lista = z.array(z.unknown()).parse(JSON.parse(bruto));
    return lista.flatMap((x) => { const p = ItemMemoria.safeParse(x); return p.success ? [p.data] : []; });
  } catch {
    return [];
  }
}
export function gravar(itens: ItemMemoria[], armazem: Pick<Storage, "setItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): boolean {
  try {
    armazem?.setItem(CHAVE, JSON.stringify(itens.slice(0, LIMITE_ITENS)));
    return !!armazem;
  } catch {
    return false;
  }
}

/** Adiciona ou, se vier com `id` existente, edita. Devolve a nova lista (nunca muta a anterior). Lança se a entrada for inválida ou se a lista estiver cheia. */
export function salvar(itens: ItemMemoria[], e: Entrada, agora = Date.now()): ItemMemoria[] {
  const existente = e.id ? itens.find((i) => i.id === e.id) : undefined;
  const item = ItemMemoria.parse({ ...e, id: existente?.id ?? e.id ?? novoId(), criada: existente?.criada ?? agora, atualizada: agora });
  if (existente) return itens.map((i) => (i.id === item.id ? item : i));
  const limpa = itens.filter((i) => vivo(i, agora));
  if (limpa.length >= LIMITE_ITENS) throw new Error("Memória cheia: apague ou deixe expirar itens antes de guardar mais.");
  return [item, ...limpa];
}
export const esquecer = (itens: ItemMemoria[], id: string) => itens.filter((i) => i.id !== id);
export const podarExpirados = (itens: ItemMemoria[], agora = Date.now()) => itens.filter((i) => vivo(i, agora));

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const palavras = (s: string) => norm(s).split(/[^a-z0-9]+/).filter((w) => w.length > 2);

export type Filtro = { categoria?: Categoria; /** quem está lendo: só vê a memória individual do próprio agente */ leitor?: string; consulta?: string; agora?: number; max?: number };

/** Busca respeitando expiração e isolamento: memória de agente só é vista pelo próprio agente (e pelo dono, com leitor = "dono"). */
export function buscar(itens: ItemMemoria[], f: Filtro = {}): ItemMemoria[] {
  const agora = f.agora ?? Date.now();
  const leitor = f.leitor ?? "dono";
  const q = palavras(f.consulta ?? "");
  const pontuados = itens
    .filter((i) => vivo(i, agora))
    .filter((i) => !f.categoria || i.categoria === f.categoria)
    .filter((i) => i.categoria !== "agente" || leitor === "dono" || i.agente === leitor)
    .map((i) => {
      if (!q.length) return { i, s: 1 };
      const alvo = new Set(palavras(`${i.titulo} ${i.texto}`));
      return { i, s: q.filter((w) => alvo.has(w)).length };
    })
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || b.i.atualizada - a.i.atualizada);
  return pontuados.slice(0, f.max ?? 8).map((x) => x.i);
}

/** No formato que o chat já aceita (`memoria: { titulo, trecho }`); hipótese sai marcada como tal. */
export function paraPrompt(itens: ItemMemoria[]): { fonte: "memoria"; titulo: string; trecho: string }[] {
  return itens.map((i) => ({ fonte: "memoria" as const, titulo: i.titulo.slice(0, 80), trecho: `${i.natureza === "hipotese" ? "(hipótese, não confirmada) " : ""}${i.texto}`.slice(0, 420) }));
}
