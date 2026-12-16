import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Arquivos do agente, SEMPRE dentro de uma pasta-raiz escolhida pelo dono do servidor (MAXIMUS_ARQUIVOS_DIR).
 * Sem a variável, não há acesso nenhum. Defesas: caminho relativo apenas, sem ".." que saia da raiz, sem atalhos (symlink) que
 * apontem para fora (confere o caminho real), só extensões de texto, teto de tamanho, sem arquivos ocultos.
 * Ler e listar são leitura; escrever pede aprovação (escrita); apagar é irreversível e sempre pede aprovação.
 */
export const LIMITE_ARQUIVO = 200_000;
export const EXTENSOES = /\.(md|markdown|txt|json|csv|tsv|log)$/i;

export class ErroArquivo extends Error {}

export async function resolverSeguro(raiz: string, rel: string, deveExistir = true): Promise<string> {
  if (!raiz) throw new ErroArquivo("O acesso a arquivos não está ligado neste servidor (falta MAXIMUS_ARQUIVOS_DIR).");
  if (typeof rel !== "string" || rel.length > 300 || rel.includes("\0")) throw new ErroArquivo("Caminho inválido.");
  if (path.isAbsolute(rel) || /^[a-z]:/i.test(rel)) throw new ErroArquivo("Use um caminho relativo à pasta liberada.");
  const base = await fs.realpath(raiz);
  const alvo = path.resolve(base, rel || ".");
  if (alvo !== base && !alvo.startsWith(base + path.sep)) throw new ErroArquivo("Esse caminho sai da pasta liberada.");
  if (path.relative(base, alvo).split(path.sep).some((p) => p.startsWith("."))) throw new ErroArquivo("Arquivos e pastas ocultos não são acessíveis.");
  // o caminho REAL (depois de seguir atalhos) também precisa estar dentro; para arquivo novo, vale o da pasta que o contém
  let existente = alvo;
  for (;;) {
    try {
      const real = await fs.realpath(existente);
      if (real !== base && !real.startsWith(base + path.sep)) throw new ErroArquivo("Esse caminho aponta para fora da pasta liberada.");
      break;
    } catch (e) {
      if (e instanceof ErroArquivo) throw e;
      if (existente === base) break;
      if (deveExistir && existente === alvo) throw new ErroArquivo("Não encontrei esse arquivo ou pasta.");
      existente = path.dirname(existente);
    }
  }
  return alvo;
}

export async function listar(raiz: string, rel = ""): Promise<{ nome: string; pasta: boolean; tamanho: number }[]> {
  const dir = await resolverSeguro(raiz, rel);
  const st = await fs.stat(dir);
  if (!st.isDirectory()) throw new ErroArquivo("Isso não é uma pasta.");
  const itens = await fs.readdir(dir, { withFileTypes: true });
  const out: { nome: string; pasta: boolean; tamanho: number }[] = [];
  for (const d of itens.filter((x) => !x.name.startsWith(".")).slice(0, 200)) {
    if (d.isSymbolicLink()) continue;
    const s = await fs.stat(path.join(dir, d.name));
    out.push({ nome: d.name, pasta: d.isDirectory(), tamanho: d.isDirectory() ? 0 : s.size });
  }
  return out.sort((a, b) => Number(b.pasta) - Number(a.pasta) || a.nome.localeCompare(b.nome));
}

export async function ler(raiz: string, rel: string): Promise<string> {
  if (!EXTENSOES.test(rel)) throw new ErroArquivo("Só leio arquivos de texto (md, txt, json, csv, log).");
  const f = await resolverSeguro(raiz, rel);
  const st = await fs.stat(f);
  if (!st.isFile()) throw new ErroArquivo("Isso não é um arquivo.");
  if (st.size > LIMITE_ARQUIVO) throw new ErroArquivo(`Arquivo grande demais (${st.size} bytes; o limite é ${LIMITE_ARQUIVO}).`);
  return (await fs.readFile(f, "utf8")).replace(/\0/g, "");
}

export async function escrever(raiz: string, rel: string, conteudo: string, sobrescrever = false): Promise<{ bytes: number; criado: boolean }> {
  if (!EXTENSOES.test(rel)) throw new ErroArquivo("Só escrevo arquivos de texto (md, txt, json, csv, log).");
  if (Buffer.byteLength(conteudo) > LIMITE_ARQUIVO) throw new ErroArquivo("Conteúdo grande demais.");
  const f = await resolverSeguro(raiz, rel, false);
  const existe = await fs.stat(f).then(() => true, () => false);
  if (existe && !sobrescrever) throw new ErroArquivo("Esse arquivo já existe; confirme que quer sobrescrever.");
  await fs.mkdir(path.dirname(f), { recursive: true });
  // revalida depois de criar as pastas: o pai agora existe e precisa continuar dentro da raiz
  await resolverSeguro(raiz, rel, false);
  await fs.writeFile(f, conteudo, "utf8");
  return { bytes: Buffer.byteLength(conteudo), criado: !existe };
}

export async function apagar(raiz: string, rel: string): Promise<void> {
  if (!EXTENSOES.test(rel)) throw new ErroArquivo("Só apago arquivos de texto (md, txt, json, csv, log).");
  const f = await resolverSeguro(raiz, rel);
  const st = await fs.stat(f);
  if (!st.isFile()) throw new ErroArquivo("Só apago arquivos, nunca pastas.");
  await fs.unlink(f);
}
