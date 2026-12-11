import { describe, expect, it } from "vitest";
import { RAIZ_COFRE, cofreParaZip, montarCofre, nomeNota } from "@/lib/obsidian/cofre";
import { lerCofrePasta, obsidianParaTexto, tagsDaNota, type LeitorPasta } from "@/lib/obsidian/importar";
import { lerZip } from "@/lib/fabrica/zip";
import { addGoal, emptyState } from "@/lib/store";
import { addTask } from "@/lib/agenda";
import { projetoVazio } from "@/lib/fabrica/projeto";
import { AGENTS } from "@/lib/agents";
import { MODES } from "@/lib/modes";

const agora = new Date("2026-03-10T12:00:00Z");
function cofre(extra?: (p: ReturnType<typeof projetoVazio>) => void) {
  let s = addGoal(emptyState(), "Saúde", "Correr 5 km");
  s = addTask(s, { texto: "Ligar para [[Ana]] | tarefa #1", data: "2026-03-10" });
  const p = projetoVazio();
  p.vendas.leads = [{ id: "l1", nome: "Cliente Secreto", contato: "segredo@exemplo.com +55 11 99999-0000", etapa: "novo", valor: 100, proximo: "", nota: "ligar" }] as never;
  extra?.(p);
  return montarCofre({ goals: s.goals, tarefas: s.tarefas, projeto: p, agora });
}

describe("cofre do Obsidian (exportar)", () => {
  const arqs = cofre();
  const nomes = new Set(arqs.map((a) => a.caminho.replace(/^.*\//, "").replace(/\.md$/, "")));

  it("tem a nota inicial, um nota por agente e por modo, e a configuração do Obsidian", () => {
    const c = arqs.map((a) => a.caminho);
    expect(c.some((x) => /^MAXIMUS\.md$/.test(x))).toBe(true);
    for (const a of Object.values(AGENTS)) expect(nomes.has(nomeNota(a.name)), a.name).toBe(true);
    for (const m of MODES) expect(arqs.some((a) => a.texto.includes(m.nome)), m.nome).toBe(true);
    for (const f of [".obsidian/app.json", ".obsidian/core-plugins.json", ".obsidian/graph.json", ".obsidian/templates.json"]) expect(c, f).toContain(f);
  });
  it("os JSON da configuração são válidos", () => {
    for (const a of arqs.filter((x) => x.caminho.endsWith(".json"))) expect(() => JSON.parse(a.texto), a.caminho).not.toThrow();
  });
  it("todo [[link]] aponta para uma nota que existe (o grafo não tem fios soltos)", () => {
    const quebrados: string[] = [];
    for (const a of arqs.filter((x) => x.caminho.endsWith(".md") && !x.caminho.startsWith("Modelos/"))) {
      for (const m of a.texto.replace(/```[\s\S]*?```|`[^`\n]*`/g, "").replace(/\[\[ \]\]|\[\[assim\]\]/g, "").matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)) if (!nomes.has(m[1].trim())) quebrados.push(`${a.caminho} -> ${m[1]}`);
    }
    expect(quebrados).toEqual([]);
  });
  it("nomes de arquivo são seguros e não se repetem", () => {
    const caminhos = arqs.map((a) => a.caminho.toLowerCase());
    expect(new Set(caminhos).size).toBe(caminhos.length);
    for (const c of caminhos) {
      expect(c).not.toMatch(/\.\.|^\/|\\|[<>:"|?*]/);
      expect(c.split("/").every((p) => p.length > 0 && p.length <= 100)).toBe(true);
    }
  });
  it("não vaza contatos, leads, chaves nem perfil", () => {
    const tudo = arqs.map((a) => a.texto).join("\n");
    expect(tudo).not.toContain("segredo@exemplo.com");
    expect(tudo).not.toContain("Cliente Secreto");
    expect(tudo).not.toMatch(/sk-[A-Za-z0-9]{10,}|Bearer\s+[A-Za-z0-9._-]{20,}|AIza[0-9A-Za-z_-]{20,}/);
  });
  it("metas e tarefas entram, e caracteres do Obsidian no texto do usuário não criam links falsos", () => {
    const tudo = arqs.map((a) => a.texto).join("\n");
    expect(tudo).toContain("Correr 5 km");
    expect(tudo).not.toContain("[[Ana]]");
  });
  it("os modelos usam os campos {{date}} e {{title}}", () => {
    const m = arqs.filter((a) => a.caminho.startsWith("Modelos/")).map((a) => a.texto).join("\n");
    expect(m).toMatch(/\{\{date(:[^}]*)?\}\}/);
    expect(m).toMatch(/\{\{title\}\}/);
  });
  it("é determinístico para a mesma entrada", () => {
    expect(cofre()).toEqual(cofre());
  });
  it("o .zip tem a pasta raiz, CRC correto e volta igual", () => {
    const z = lerZip(cofreParaZip(arqs));
    expect(z.length).toBe(arqs.length);
    expect(z.every((x) => x.nome.startsWith(`${RAIZ_COFRE}/`) && x.crcOk)).toBe(true);
    const dec = new TextDecoder();
    const casa = new Map(z.map((x) => [x.nome, dec.decode(x.dados)]));
    for (const a of arqs) expect(casa.get(`${RAIZ_COFRE}/${a.caminho}`)).toBe(a.texto);
  });
  it("nomeNota limpa o que o Obsidian não aceita", () => {
    expect(nomeNota('a/b\\c:d*e?"f<g>h|i#j[k]l^m')).not.toMatch(/[\\/:*?"<>|#[\]^]/);
    expect(nomeNota("   ")).toBe("Sem título");
    expect(nomeNota("x".repeat(500)).length).toBeLessThanOrEqual(80);
  });
});

describe("Obsidian → memória (importar)", () => {
  it("tira propriedades, comentários, embeds e converte os links", () => {
    const md = `---\ntags: [a, b]\n---\n# Título\nVeja [[Outra nota|apelido]] e [[Nota#Seção]] e [[Simples]].\n%%segredo do autor%%\n![[imagem.png]]\n> [!tip] Dica\n> texto ^abc123\n\n\n\nFim`;
    const t = obsidianParaTexto(md);
    expect(t).not.toMatch(/tags:|%%|\[\[|!\[\[|\[!tip\]|\^abc123/);
    expect(t).toContain("apelido");
    expect(t).toContain("Nota");
    expect(t).toContain("Simples");
    expect(t).toContain("Fim");
    expect(t).not.toMatch(/\n{3,}/);
  });
  it("lê tags em lista e em linha, e ignora sem propriedades", () => {
    expect(tagsDaNota("---\ntags: [um, \"#dois\"]\n---\nx")).toEqual(["um", "dois"]);
    expect(tagsDaNota("---\ntags:\n  - alfa\n  - beta\n---\nx")).toEqual(["alfa", "beta"]);
    expect(tagsDaNota("sem propriedades")).toEqual([]);
  });
  const arvore: Record<string, { pasta: boolean; texto?: string }> = {
    "": { pasta: true }, "a.md": { pasta: false, texto: "# Nota A\nTexto de exemplo com [[B]] ligado." }, "b.txt": { pasta: false, texto: "x" },
    ".obsidian": { pasta: true }, ".obsidian/app.json": { pasta: false, texto: "{}" }, ".oculta.md": { pasta: false, texto: "x" },
    "sub": { pasta: true }, "sub/c.md": { pasta: false, texto: "Nota C com conteúdo suficiente." }, "sub/fundo": { pasta: true }, "sub/fundo/d.md": { pasta: false, texto: "Nota D com conteúdo suficiente." }, "sub/fundo/mais": { pasta: true }, "sub/fundo/mais/e.md": { pasta: false, texto: "Nota E com conteúdo suficiente." },
    "grande.md": { pasta: false, texto: "g".repeat(30_000) },
  };
  const leitor = (log: string[] = []): LeitorPasta => ({
    async listar(_p, c = "") {
      const pref = c ? `${c}/` : "";
      return Object.entries(arvore).filter(([k]) => k && k.startsWith(pref) && !k.slice(pref.length).includes("/") && k !== c).map(([k, v]) => ({ nome: k.slice(pref.length), pasta: v.pasta, tamanho: v.texto?.length ?? 0 })).filter((i) => i.nome);
    },
    async ler(_p, c) { log.push(c); return arvore[c].texto ?? ""; },
  });
  it("percorre só .md, pula pontos, respeita a profundidade e marca as truncadas", async () => {
    const log: string[] = [];
    const r = await lerCofrePasta("cofre", leitor(log), { maxNivel: 3 });
    const nomes = r.notas.map((n) => n.caminho).sort();
    expect(nomes).toEqual(["a.md", "grande.md", "sub/c.md", "sub/fundo/d.md"]);
    expect(log.some((x) => x.startsWith("."))).toBe(false);
    expect(r.truncadas).toBe(1);
  });
  it("respeita o máximo de notas e sobrevive a erro de leitura", async () => {
    expect((await lerCofrePasta("cofre", leitor(), { maxArquivos: 2 })).notas.length).toBe(2);
    const ruim: LeitorPasta = { listar: async () => { throw new Error("x"); }, ler: async () => "" };
    const r = await lerCofrePasta("cofre", ruim);
    expect(r.notas).toEqual([]);
    expect(r.pulados).toBeGreaterThan(0);
  });
  it("ignora nomes com .. ou barra invertida vindos do PC", async () => {
    const l: LeitorPasta = { listar: async () => [{ nome: "..\\x.md", pasta: false, tamanho: 1 }, { nome: "a..b.md", pasta: false, tamanho: 1 }, { nome: "ok.md", pasta: false, tamanho: 1 }], ler: async () => "texto de nota com tamanho suficiente" };
    expect((await lerCofrePasta("p", l)).notas.map((n) => n.caminho)).toEqual(["ok.md"]);
  });
});
