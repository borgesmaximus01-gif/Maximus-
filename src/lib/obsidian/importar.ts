/**
 * Do Obsidian para a memória do MAXIMUS: limpa a marcação própria do Obsidian (propriedades, [[links]], comentários)
 * e lê um cofre inteiro pela Ponte do PC. Só lê; nada é escrito no seu computador.
 */

const FRONT = /^﻿?---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/;

/** Texto limpo de uma nota do Obsidian, pronto para a busca da memória. */
export function obsidianParaTexto(md: string): string {
  return md
    .replace(FRONT, "")
    .replace(/%%[\s\S]*?%%/g, "")
    .replace(/!\[\[[^\]\n]*\]\]/g, "")
    .replace(/\[\[([^\]|#\n]+)(?:#[^\]|\n]*)?\|([^\]\n]+)\]\]/g, "$2")
    .replace(/\[\[([^\]|#\n]+)(?:#[^\]\n]*)?\]\]/g, "$1")
    .replace(/^\s*>\s*\[![\w-]+\][+-]?\s*/gm, "> ")
    .replace(/\s\^[A-Za-z0-9-]{4,}$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Primeira propriedade `tags` do front matter, para o MAXIMUS saber do que a nota trata. */
export function tagsDaNota(md: string): string[] {
  const f = md.match(FRONT)?.[0] ?? "";
  const m = f.match(/^tags:\s*(?:\[([^\]\n]*)\]|((?:\r?\n[ \t]*-[ \t]+.+)+))/m);
  if (!m) return [];
  const bruto = m[1] ?? (m[2] ?? "").replace(/^\s*-\s*/gm, ",");
  return bruto.split(",").map((t) => t.trim().replace(/^["'#\s]+|["'\s]+$/g, "")).filter(Boolean).slice(0, 10);
}

export type ItemPasta = { nome: string; pasta: boolean; tamanho: number };
export type LeitorPasta = {
  listar: (pasta: string, caminho?: string) => Promise<ItemPasta[]>;
  ler: (pasta: string, caminho: string) => Promise<string>;
};
export type NotaLida = { caminho: string; texto: string };
export type ResultadoCofre = { notas: NotaLida[]; pulados: number; truncadas: number };

const ignorar = (nome: string) => nome.startsWith(".") || nome.toLowerCase() === "node_modules";

/**
 * Percorre a pasta (até `maxNivel` níveis e `maxArquivos` notas) lendo só arquivos .md.
 * Pastas e arquivos que começam com ponto (.obsidian, .trash) ficam de fora.
 */
export async function lerCofrePasta(pasta: string, leitor: LeitorPasta, o: { maxArquivos?: number; maxNivel?: number; aoProgresso?: (n: number) => void } = {}): Promise<ResultadoCofre> {
  const maxArq = o.maxArquivos ?? 150;
  const maxNivel = o.maxNivel ?? 3;
  const notas: NotaLida[] = [];
  let pulados = 0;
  let truncadas = 0;
  const fila: { caminho: string; nivel: number }[] = [{ caminho: "", nivel: 0 }];
  while (fila.length && notas.length < maxArq) {
    const { caminho, nivel } = fila.shift() as { caminho: string; nivel: number };
    let itens: ItemPasta[];
    try {
      itens = await leitor.listar(pasta, caminho || undefined);
    } catch {
      pulados++;
      continue;
    }
    for (const it of itens) {
      if (notas.length >= maxArq) break;
      if (ignorar(it.nome) || it.nome.includes("..") || /[\\]/.test(it.nome)) continue;
      const rel = caminho ? `${caminho}/${it.nome}` : it.nome;
      if (it.pasta) {
        if (nivel + 1 < maxNivel) fila.push({ caminho: rel, nivel: nivel + 1 });
        continue;
      }
      if (!/\.md$/i.test(it.nome)) continue;
      try {
        const bruto = await leitor.ler(pasta, rel);
        if (bruto.length >= 20_000 || it.tamanho > 200 * 1024) truncadas++;
        const texto = obsidianParaTexto(bruto);
        if (texto.length >= 20) notas.push({ caminho: rel, texto });
        else pulados++;
        o.aoProgresso?.(notas.length);
      } catch {
        pulados++;
      }
    }
  }
  return { notas, pulados, truncadas };
}
