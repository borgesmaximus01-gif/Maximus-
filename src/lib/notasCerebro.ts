/**
 * Cérebro conectado (inspirado no Obsidian, sem usar o código dele): notas com [[links]], #tags e propriedades,
 * backlinks, grafo e busca híbrida (texto + título + tags + vizinhança no grafo). Tudo local, no navegador.
 * Documentos da Biblioteca entram no grafo como nós de leitura; as notas só viram "conhecimento" se o dono as escrever.
 */
export type Nota = { id: string; titulo: string; corpo: string; criado: number; editado: number };
export type NotaAnalisada = { id: string; titulo: string; links: string[]; tags: string[]; props: Record<string, string>; texto: string };
export type Grafo = { nos: { id: string; rotulo: string; tipo: "nota" | "doc" | "tag"; grau: number }[]; arestas: { de: string; para: string; tipo: "link" | "tag" | "doc" }[] };

const CHAVE = "maximus.cerebro.v1";
export const LIMITES = { notas: 2000, corpo: 40_000, titulo: 120 } as const;

export const normaliza = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const slug = (s: string) => normaliza(s).replace(/\s+/g, " ");

export function analisar(n: Pick<Nota, "id" | "titulo" | "corpo">): NotaAnalisada {
  let corpo = n.corpo;
  const props: Record<string, string> = {};
  // propriedades: bloco --- chave: valor --- no início, como no Obsidian
  const fm = /^---\n([\s\S]*?)\n---\n?/.exec(corpo);
  if (fm) {
    for (const l of fm[1].split("\n")) {
      const m = /^([\w\- À-ÿ]{1,40}):\s*(.{0,300})$/.exec(l.trim());
      if (m) props[normaliza(m[1])] = m[2].trim();
    }
    corpo = corpo.slice(fm[0].length);
  }
  const links = [...new Set([...corpo.matchAll(/\[\[([^\]|#\n]{1,120})(?:#[^\]|\n]*)?(?:\|[^\]\n]*)?\]\]/g)].map((m) => m[1].trim()).filter(Boolean))];
  const tags = [...new Set([...corpo.matchAll(/(?:^|\s)#([\p{L}][\p{L}\p{N}_/-]{0,40})/gu)].map((m) => normaliza(m[1])))];
  if (props.tags) for (const t of props.tags.replace(/[\[\]]/g, "").split(/[,\s]+/).filter(Boolean)) tags.push(normaliza(t.replace(/^#/, "")));
  return { id: n.id, titulo: n.titulo, links, tags: [...new Set(tags)], props, texto: corpo };
}

export function carregar(ls: Pick<Storage, "getItem">): Nota[] {
  try {
    const v = JSON.parse(ls.getItem(CHAVE) ?? "[]");
    if (!Array.isArray(v)) return [];
    return v.filter((n): n is Nota => n && typeof n.id === "string" && typeof n.titulo === "string" && typeof n.corpo === "string" && typeof n.criado === "number").slice(0, LIMITES.notas).map((n) => ({ ...n, editado: typeof n.editado === "number" ? n.editado : n.criado }));
  } catch {
    return [];
  }
}
export const salvar = (ls: Pick<Storage, "setItem">, notas: Nota[]) => ls.setItem(CHAVE, JSON.stringify(notas.slice(0, LIMITES.notas)));

export function criar(notas: Nota[], titulo: string, corpo: string, agora = Date.now()): { notas: Nota[]; erro?: string; nota?: Nota } {
  const t = titulo.replace(/[\n\r\[\]|#]/g, " ").trim().slice(0, LIMITES.titulo);
  if (!t) return { notas, erro: "Dê um título à nota." };
  if (notas.length >= LIMITES.notas) return { notas, erro: "Limite de notas atingido." };
  if (notas.some((n) => slug(n.titulo) === slug(t))) return { notas, erro: "Já existe uma nota com esse título." };
  const nota: Nota = { id: `n-${agora.toString(36)}${Math.random().toString(36).slice(2, 6)}`, titulo: t, corpo: corpo.slice(0, LIMITES.corpo), criado: agora, editado: agora };
  return { notas: [nota, ...notas], nota };
}
export const editar = (notas: Nota[], id: string, corpo: string, agora = Date.now()): Nota[] => notas.map((n) => (n.id === id ? { ...n, corpo: corpo.slice(0, LIMITES.corpo), editado: agora } : n));
export const apagar = (notas: Nota[], id: string): Nota[] => notas.filter((n) => n.id !== id);

/** Notas que apontam para `id` (backlinks), por título, sem diferenciar acento ou maiúscula. */
export function backlinks(notas: Nota[], id: string): Nota[] {
  const alvo = notas.find((n) => n.id === id);
  if (!alvo) return [];
  const t = slug(alvo.titulo);
  return notas.filter((n) => n.id !== id && analisar(n).links.some((l) => slug(l) === t));
}
/** Links escritos que ainda não têm nota (como o Obsidian mostra "não resolvidos"). */
export function naoResolvidos(notas: Nota[]): string[] {
  const existentes = new Set(notas.map((n) => slug(n.titulo)));
  const faltam = new Set<string>();
  for (const n of notas) for (const l of analisar(n).links) if (!existentes.has(slug(l))) faltam.add(l);
  return [...faltam].sort();
}

export function grafo(notas: Nota[], docs: { id: string; nome: string; texto: string }[] = []): Grafo {
  const nos = new Map<string, Grafo["nos"][number]>();
  const arestas: Grafo["arestas"] = [];
  const porTitulo = new Map(notas.map((n) => [slug(n.titulo), n.id]));
  const porNomeDoc = new Map(docs.map((d) => [slug(d.nome.replace(/\.[^.]+$/, "")), d.id]));
  for (const n of notas) nos.set(n.id, { id: n.id, rotulo: n.titulo, tipo: "nota", grau: 0 });
  for (const n of notas) {
    const a = analisar(n);
    for (const l of a.links) {
      const k = slug(l);
      const alvo = porTitulo.get(k);
      if (alvo && alvo !== n.id) arestas.push({ de: n.id, para: alvo, tipo: "link" });
      else if (porNomeDoc.has(k)) {
        const d = docs.find((x) => x.id === porNomeDoc.get(k))!;
        nos.set(`doc:${d.id}`, { id: `doc:${d.id}`, rotulo: d.nome, tipo: "doc", grau: 0 });
        arestas.push({ de: n.id, para: `doc:${d.id}`, tipo: "doc" });
      }
    }
    for (const t of a.tags) {
      nos.set(`tag:${t}`, { id: `tag:${t}`, rotulo: `#${t}`, tipo: "tag", grau: 0 });
      arestas.push({ de: n.id, para: `tag:${t}`, tipo: "tag" });
    }
  }
  for (const e of arestas) {
    const a = nos.get(e.de), b = nos.get(e.para);
    if (a) a.grau++;
    if (b) b.grau++;
  }
  return { nos: [...nos.values()], arestas };
}

/** Posições do grafo por forças (repulsão + molas + gravidade), determinístico: mesma entrada, mesmo desenho. */
export function layout(g: Grafo, largura = 640, altura = 420, passos = 220): Map<string, [number, number]> {
  const pos = new Map<string, [number, number, number, number]>();
  g.nos.forEach((n, i) => {
    const a = (i / Math.max(1, g.nos.length)) * Math.PI * 2;
    pos.set(n.id, [largura / 2 + Math.cos(a) * largura * 0.3, altura / 2 + Math.sin(a) * altura * 0.3, 0, 0]);
  });
  for (let s = 0; s < passos; s++) {
    const cool = 1 - s / passos;
    const ids = g.nos.map((n) => n.id);
    for (let i = 0; i < ids.length; i++)
      for (let j = i + 1; j < ids.length; j++) {
        const A = pos.get(ids[i])!, B = pos.get(ids[j])!;
        let dx = A[0] - B[0], dy = A[1] - B[1];
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) { dx = (i % 2) + 0.5; dy = (j % 2) + 0.5; d2 = 1; }
        const f = 2600 / d2;
        const d = Math.sqrt(d2);
        A[2] += (dx / d) * f; A[3] += (dy / d) * f;
        B[2] -= (dx / d) * f; B[3] -= (dy / d) * f;
      }
    for (const e of g.arestas) {
      const A = pos.get(e.de), B = pos.get(e.para);
      if (!A || !B) continue;
      const dx = B[0] - A[0], dy = B[1] - A[1];
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - 90) * 0.04;
      A[2] += (dx / d) * f; A[3] += (dy / d) * f;
      B[2] -= (dx / d) * f; B[3] -= (dy / d) * f;
    }
    for (const p of pos.values()) {
      p[2] += (largura / 2 - p[0]) * 0.01; p[3] += (altura / 2 - p[1]) * 0.01;
      p[0] = Math.min(largura - 20, Math.max(20, p[0] + Math.max(-20, Math.min(20, p[2])) * cool));
      p[1] = Math.min(altura - 20, Math.max(20, p[1] + Math.max(-20, Math.min(20, p[3])) * cool));
      p[2] = 0; p[3] = 0;
    }
  }
  return new Map([...pos].map(([k, v]) => [k, [v[0], v[1]] as [number, number]]));
}

const palavras = (s: string) => normaliza(s).split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1);
export type Resultado = { id: string; titulo: string; score: number; motivos: string[]; trecho: string; origem: "nota" | "doc" };

/**
 * Busca híbrida: BM25 sobre o texto, bônus por título e tag, e propagação de 15% da pontuação aos vizinhos do grafo
 * (nota ligada a uma boa resposta sobe um pouco). Sem modelo de linguagem: o ranking é explicável pelos "motivos".
 */
export function buscarHibrido(notas: Nota[], docs: { id: string; nome: string; texto: string }[], consulta: string, k = 8): Resultado[] {
  const q = palavras(consulta);
  if (!q.length) return [];
  type Item = { id: string; titulo: string; texto: string; tags: string[]; origem: "nota" | "doc"; tf: Map<string, number>; len: number };
  const itens: Item[] = [
    ...notas.map((n) => { const a = analisar(n); return { id: n.id, titulo: n.titulo, texto: a.texto, tags: a.tags, origem: "nota" as const, ...contar(`${n.titulo} ${a.texto}`) }; }),
    ...docs.map((d) => ({ id: `doc:${d.id}`, titulo: d.nome, texto: d.texto, tags: [] as string[], origem: "doc" as const, ...contar(`${d.nome} ${d.texto.slice(0, 200_000)}`) })),
  ];
  const N = itens.length || 1;
  const media = itens.reduce((s, i) => s + i.len, 0) / N || 1;
  const df = new Map<string, number>();
  for (const it of itens) for (const w of new Set(q)) if (it.tf.has(w)) df.set(w, (df.get(w) ?? 0) + 1);
  const bruto = new Map<string, Resultado>();
  for (const it of itens) {
    let s = 0;
    const motivos: string[] = [];
    for (const w of q) {
      const f = it.tf.get(w) ?? 0;
      if (!f) continue;
      const idf = Math.log(1 + (N - (df.get(w) ?? 0) + 0.5) / ((df.get(w) ?? 0) + 0.5));
      s += idf * ((f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (it.len / media))));
    }
    if (s > 0) motivos.push("texto");
    const t = normaliza(it.titulo);
    if (q.some((w) => t.includes(w))) { s += 2; motivos.push("título"); }
    if (q.some((w) => it.tags.includes(w))) { s += 1.5; motivos.push("tag"); }
    if (s > 0) bruto.set(it.id, { id: it.id, titulo: it.titulo, score: s, motivos, trecho: trecho(it.texto, q), origem: it.origem });
  }
  const g = grafo(notas, docs);
  for (const e of g.arestas) {
    for (const [a, b] of [[e.de, e.para], [e.para, e.de]] as const) {
      const ra = bruto.get(a);
      if (!ra) continue;
      const rb = bruto.get(b);
      if (rb && !rb.motivos.includes("vizinho")) { rb.score += ra.score * 0.15; rb.motivos.push("vizinho"); }
    }
  }
  return [...bruto.values()].sort((a, b) => b.score - a.score).slice(0, k);
}
function contar(t: string) {
  const ws = palavras(t);
  const tf = new Map<string, number>();
  for (const w of ws) tf.set(w, (tf.get(w) ?? 0) + 1);
  return { tf, len: ws.length || 1 };
}
function trecho(texto: string, q: string[]): string {
  const n = normaliza(texto);
  let i = -1;
  for (const w of q) { i = n.indexOf(w); if (i >= 0) break; }
  const ini = Math.max(0, i - 60);
  return texto.slice(ini, ini + 220).replace(/\s+/g, " ").trim();
}
