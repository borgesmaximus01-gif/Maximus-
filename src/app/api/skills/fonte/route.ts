import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { avaliarExterna, caminhoValido, lerSkillMd, repoPermitido } from "@/lib/skills/importar";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

/*
 * Descoberta de skills em repositórios públicos permitidos (api.github.com e raw.githubusercontent.com, hosts fixos; sem custo, sem chave).
 *   { acao: "listar", repo }            → pastas candidatas (cada uma com um SKILL.md)
 *   { acao: "ler", repo, caminho }      → o SKILL.md, a licença do repositório e o parecer de segurança (nada é instalado aqui)
 * MAXIMUS_SKILL_REPOS="dono/repo,dono/outro" amplia a lista de repositórios aceitos. Texto de fora é dado: o dono revê e aprova.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_SKILLS) || 12, 30, 4_000);
const Corpo = z.discriminatedUnion("acao", [
  z.object({ acao: z.literal("listar"), repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/) }).strict(),
  z.object({ acao: z.literal("ler"), repo: z.string().regex(/^[\w.-]+\/[\w.-]+$/), caminho: z.string().max(200) }).strict(),
]);
const extras = () => (process.env.MAXIMUS_SKILL_REPOS ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const GH = { Accept: "application/vnd.github+json", "User-Agent": "maximus-skills" };

async function json(url: string): Promise<unknown> {
  const r = await fetch(url, { headers: GH, signal: AbortSignal.timeout(10_000), redirect: "error" });
  if (r.status === 403 || r.status === 429) throw new Error("O limite gratuito do GitHub foi atingido; tente de novo daqui a alguns minutos.");
  if (!r.ok) throw new Error(`GitHub respondeu ${r.status}.`);
  return r.json();
}

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, "Requisição inválida.");
  const c = p.data;
  if (!repoPermitido(c.repo, extras())) return falha(403, "Esse repositório não está na lista permitida.");
  try {
    if (c.acao === "listar") {
      const raiz = (await json(`https://api.github.com/repos/${c.repo}/contents`)) as { name: string; type: string }[];
      const pastas = raiz.filter((x) => x.type === "dir" && !x.name.startsWith(".")).map((x) => x.name);
      const candidatos = pastas.includes("skills") ? ((await json(`https://api.github.com/repos/${c.repo}/contents/skills`)) as { name: string; type: string }[]).filter((x) => x.type === "dir").map((x) => `skills/${x.name}`) : pastas;
      return Response.json({ itens: candidatos.slice(0, 80) }, { headers: SEM_CACHE });
    }
    if (!caminhoValido(c.caminho)) return falha(400, "Caminho inválido.");
    const [lic, raw] = await Promise.all([
      json(`https://api.github.com/repos/${c.repo}/license`).catch(() => null) as Promise<{ license?: { spdx_id?: string } } | null>,
      fetch(`https://raw.githubusercontent.com/${c.repo}/HEAD/${c.caminho}/SKILL.md`, { headers: { "User-Agent": "maximus-skills" }, signal: AbortSignal.timeout(10_000), redirect: "error" }),
    ]);
    if (!raw.ok) return falha(404, "Não achei um SKILL.md nesse caminho.");
    const texto = (await raw.text()).slice(0, 100_000);
    const s = lerSkillMd(texto, `https://github.com/${c.repo}/tree/HEAD/${c.caminho}`, lic?.license?.spdx_id && lic.license.spdx_id !== "NOASSERTION" ? lic.license.spdx_id : null);
    if (!s) return falha(422, "O arquivo não está no formato SKILL.md (faltou o cabeçalho com name).");
    return Response.json({ skill: { nome: s.nome, descricao: s.descricao, licenca: s.licenca, url: s.url }, parecer: avaliarExterna(s) }, { headers: SEM_CACHE });
  } catch (err) {
    return falha(502, err instanceof Error ? err.message : "Falhou.");
  }
}
export const GET = soPost();
