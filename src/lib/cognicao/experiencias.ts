import { z } from "../zod";
import type { CausaFalha } from "./tipos";

/**
 * Biblioteca de experiências: o que o Max tentou, em que contexto, o que deu e por quê. Antes de montar uma estratégia nova, ele busca aqui.
 * Procedimentos que deram certo várias vezes, sem nenhuma falha nas mesmas condições, viram CANDIDATOS a skill interna; só viram skill
 * depois de passar nos testes de regressão. Nada aqui altera política de segurança nem amplia permissão: o que tentar isso é recusado.
 */
export const Experiencia = z
  .object({
    id: z.string().regex(/^[a-z0-9:_-]{1,80}$/),
    problema: z.string().min(3).max(400),
    contexto: z.array(z.string().max(60)).max(12).default([]),
    estrategia: z.string().min(3).max(600),
    resultado: z.enum(["sucesso", "falha"]),
    causa: z.enum(["conhecimento", "interpretacao", "planejamento", "ferramenta", "permissao", "infraestrutura", "implementacao"]).optional(),
    alternativa: z.string().max(600).optional(),
    condicoes: z.record(z.string(), z.string().max(80)).default({}),
    evidencias: z.array(z.string().max(300)).max(8).default([]),
    quando: z.string().max(40),
  })
  .strict();
export type Experiencia = z.infer<typeof Experiencia>;

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const palavras = (s: string) => new Set((norm(s).match(/[a-z0-9]+/g) ?? []).filter((w) => w.length >= 4).map((w) => (w.length > 5 ? w.slice(0, 5) : w)));

/** Assuntos que o Max nunca altera sozinho. */
const SEGURANCA = /\b(pol[ií]tica de seguran[cç]a|permiss[aãõo]\w*|allowlist|lista de permitidos|escopo de acesso|desativ\w+ (?:a )?(?:prote[cç][aã]o|verifica[cç][aã]o|autentica[cç][aã]o)|ampli\w+ acesso|token|credencial|firewall)\b/i;
export const tocaSeguranca = (e: Pick<Experiencia, "problema" | "estrategia" | "alternativa">) => SEGURANCA.test(norm(`${e.problema} ${e.estrategia} ${e.alternativa ?? ""}`));

/** Valida uma experiência vinda de fora (arquivo, navegador). Devolve null se o formato não confere. */
export function lerExperiencia(x: unknown): Experiencia | null {
  const r = Experiencia.safeParse(x);
  return r.success ? r.data : null;
}

export type Achado = { experiencia: Experiencia; nota: number };

/**
 * As experiências mais parecidas com o problema atual. Quem falhou aparece junto com a causa e a alternativa que funcionou
 * (é o que evita repetir o erro). Condições incompatíveis com as de agora derrubam a nota: "funciona só com rede" não vale offline.
 */
export function buscarExperiencias(base: Experiencia[], problema: string, condicoesAtuais: Record<string, string> = {}, k = 3): Achado[] {
  const alvo = palavras(problema);
  if (!alvo.size) return [];
  return base
    .map((e) => {
      const p = palavras(`${e.problema} ${e.contexto.join(" ")}`);
      let comuns = 0;
      for (const w of p) if (alvo.has(w)) comuns++;
      let nota = comuns / Math.sqrt(alvo.size * Math.max(1, p.size));
      const conflito = Object.entries(e.condicoes).some(([c, v]) => c in condicoesAtuais && condicoesAtuais[c] !== v);
      if (conflito) nota *= 0.3;
      return { experiencia: e, nota };
    })
    .filter((x) => x.nota > 0.15)
    .sort((a, b) => b.nota - a.nota || a.experiencia.id.localeCompare(b.experiencia.id))
    .slice(0, k);
}

export type Candidata = { chave: string; problema: string; estrategia: string; condicoes: Record<string, string>; origem: string[] };

/** Procedimentos com `minSucessos` sucessos e NENHUMA falha com a mesma estratégia e o mesmo problema. Os que tocam segurança ficam de fora. */
export function candidatasASkill(base: Experiencia[], minSucessos = 3): Candidata[] {
  const grupos = new Map<string, Experiencia[]>();
  for (const e of base) grupos.set(`${norm(e.problema).trim()}|${norm(e.estrategia).trim()}`, [...(grupos.get(`${norm(e.problema).trim()}|${norm(e.estrategia).trim()}`) ?? []), e]);
  const out: Candidata[] = [];
  for (const [chave, es] of grupos) {
    const ok = es.filter((e) => e.resultado === "sucesso");
    if (ok.length < minSucessos || es.some((e) => e.resultado === "falha") || ok.some(tocaSeguranca)) continue;
    // só as condições em que TODOS os sucessos concordam
    const condicoes: Record<string, string> = {};
    for (const [c, v] of Object.entries(ok[0].condicoes)) if (ok.every((e) => e.condicoes[c] === v)) condicoes[c] = v;
    out.push({ chave, problema: ok[0].problema, estrategia: ok[0].estrategia, condicoes, origem: ok.map((e) => e.id) });
  }
  return out;
}

export type SkillInterna = { nome: string; versao: number; problema: string; passos: string; condicoes: Record<string, string>; origem: string[] };
export type Regressao = { nome: string; passa: (s: SkillInterna) => boolean };

/**
 * Promove uma candidata a skill versionada SE todos os testes de regressão passarem. Sem testes, não promove (nada foi verificado).
 * `anterior` é a versão em uso, para numerar a nova; a antiga continua guardada por quem chama, o que permite voltar atrás.
 */
export function promover(c: Candidata, testes: Regressao[], anterior?: SkillInterna): { skill?: SkillInterna; motivo: string } {
  if (tocaSeguranca({ problema: c.problema, estrategia: c.estrategia })) return { motivo: "recusada: mexe em segurança ou permissões, o que o Max não altera sozinho" };
  if (!testes.length) return { motivo: "recusada: sem testes de regressão não há como verificar" };
  const skill: SkillInterna = { nome: norm(c.problema).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "skill", versao: (anterior?.versao ?? 0) + 1, problema: c.problema, passos: c.estrategia, condicoes: c.condicoes, origem: c.origem };
  const falhou = testes.find((t) => !t.passa(skill));
  return falhou ? { motivo: `reprovada na regressão: ${falhou.nome}` } : { skill, motivo: `promovida na versão ${skill.versao} (${testes.length} teste(s) de regressão)` };
}

export type { CausaFalha };
