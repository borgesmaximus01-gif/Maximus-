import { avaliarRisco } from "./catalogo";

/**
 * Importação de skills de fora (formato SKILL.md: frontmatter YAML com name/description e o corpo em Markdown).
 * Funções puras: lêem o texto, extraem o que importa e dizem se a instalação é segura e permitida. Nada é instalado aqui:
 * o dono revê o texto e aprova. Texto de fora é DADO até ser aprovado.
 */
export type SkillExterna = { nome: string; descricao: string; corpo: string; licenca: string | null; url: string };

const LICENCAS_LIVRES = ["mit", "apache-2.0", "apache 2.0", "bsd-2-clause", "bsd-3-clause", "isc", "cc0-1.0", "unlicense", "cc-by-4.0"];
export const licencaLivre = (l: string | null | undefined) => !!l && LICENCAS_LIVRES.some((x) => l.toLowerCase().includes(x));

export function lerSkillMd(texto: string, url: string, licencaRepo?: string | null): SkillExterna | null {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(texto.trim());
  if (!m) return null;
  const campo = (k: string) => {
    const r = new RegExp(`^${k}:\\s*(.+)$`, "mi").exec(m[1]);
    return r ? r[1].trim().replace(/^["']|["']$/g, "") : "";
  };
  const nome = campo("name");
  if (!nome) return null;
  const licenca = campo("license") || licencaRepo || null;
  return { nome: nome.slice(0, 60), descricao: campo("description").slice(0, 300), corpo: m[2].trim(), licenca: licenca ? licenca.slice(0, 40) : null, url };
}

/** O corpo inteiro das skills externas costuma passar de 2000 caracteres. Para virar instrução, entra só o começo útil; o dono vê o recorte antes de aprovar. */
export function recortar(corpo: string, max = 1800): { texto: string; cortado: boolean } {
  const limpo = corpo.replace(/\r/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  if (limpo.length <= max) return { texto: limpo, cortado: false };
  const corte = limpo.slice(0, max);
  const ult = Math.max(corte.lastIndexOf("\n\n"), corte.lastIndexOf(". "));
  return { texto: (ult > max * 0.5 ? corte.slice(0, ult + 1) : corte).trim(), cortado: true };
}

export type Avaliacao = { instalavel: boolean; motivos: string[]; avisos: string[]; texto: string; cortado: boolean };
export function avaliarExterna(s: SkillExterna): Avaliacao {
  const { texto, cortado } = recortar(s.corpo);
  const r = avaliarRisco(texto);
  const motivos = [...r.bloqueios];
  if (!licencaLivre(s.licenca)) motivos.push(`licença ${s.licenca ? `«${s.licenca}»` : "não informada"} não é uma licença livre conhecida`);
  const avisos = [...r.avisos];
  if (cortado) avisos.push("o texto original é maior que o limite e foi recortado");
  return { instalavel: motivos.length === 0, motivos, avisos, texto, cortado };
}

/** Repositórios de skills que o servidor aceita consultar. Qualquer outro endereço é recusado (evita SSRF e conteúdo arbitrário). */
export const REPOS_PERMITIDOS = ["anthropics/skills", "obra/superpowers"] as const;
export const repoPermitido = (r: string, extra: string[] = []) => [...REPOS_PERMITIDOS, ...extra].includes(r);
export const caminhoValido = (p: string) => /^[A-Za-z0-9._\-/]{1,200}$/.test(p) && !p.includes("..") && !p.startsWith("/");
