import { z } from "./zod";
import type { Curso, Passo } from "./aula";

/**
 * Aula sobre qualquer tema. Com IA ligada, o modelo escreve a aula inteira (passos, fala do professor, quadro e perguntas);
 * sem IA, a aula é montada a partir do verbete da Wikipédia, com perguntas de completar tiradas do próprio texto.
 * Tudo vira um `Curso`, o mesmo formato das aulas prontas, então a sala de aula toca igual.
 */

const t = (min: number, max: number) => z.string().trim().min(min).max(max);
const PerguntaS = z.object({ texto: t(5, 320), opcoes: z.array(t(1, 120)).length(3), certa: z.number().int().min(0).max(2), porque: t(0, 600).catch("") });
const PassoS = z.object({ titulo: t(2, 90), fala: t(20, 1500), quadro: z.array(t(2, 160)).min(1).max(6), pergunta: PerguntaS });
const AulaS = z.object({ titulo: t(2, 100), resumo: t(0, 240).catch(""), passos: z.array(PassoS).min(3).max(10) });

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
/** Id curto e estável por tema (cabe no limite de 30 caracteres das notas guardadas). */
export function idDaAula(tema: string): string {
  let h = 5381;
  for (const c of slug(tema)) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0;
  return `v-${h.toString(36)}`;
}

const cabecalho = (tema: string): Pick<Curso, "id" | "modo" | "professor" | "tags" | "fontes"> => ({ id: idDaAula(tema), modo: "estudos", professor: "logos", tags: [], fontes: [] });

/** Acha o primeiro objeto JSON do texto (o modelo às vezes cerca com ``` ou comenta) e valida tudo. `null` se não servir. */
export function aulaDeJson(texto: string, tema: string): Curso | null {
  const ini = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto.slice(ini, fim + 1));
  } catch {
    return null;
  }
  const p = AulaS.safeParse(bruto);
  if (!p.success) return null;
  const a = p.data;
  const passos: Passo[] = a.passos.map((x) => ({ titulo: x.titulo, fala: x.fala, quadro: x.quadro, pergunta: { texto: x.pergunta.texto, opcoes: x.pergunta.opcoes, certa: x.pergunta.certa, porque: x.pergunta.porque || "Releia o quadro: a resposta está nos pontos desse passo." } }));
  return { ...cabecalho(tema), titulo: a.titulo, resumo: a.resumo || `Aula sobre ${a.titulo}.`, minutos: Math.max(5, passos.length * 3), passos };
}

/* ------------------------------------------------------------ sem IA: a partir da Wikipédia */
const frases = (s: string) =>
  s
    .replace(/\[[^\]]{0,12}\]/g, "")
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÀÇ"“])/)
    .map((x) => x.trim())
    .filter((x) => x.length >= 40 && x.length <= 380);

const curto = (s: string, n: number) => {
  const c = s.replace(/[.:;]+$/, "");
  if (c.length <= n) return c;
  const corte = c.slice(0, n - 1);
  return `${corte.slice(0, Math.max(corte.lastIndexOf(" "), n / 2))}…`;
};

/** Palavra do trecho que serve de lacuna: número ou palavra capitalizada/longa que não começa a frase. */
function lacuna(frase: string): string | null {
  const ps = frase.split(/\s+/).map((w) => w.replace(/^[("“']+|[)”"',.;:!?]+$/g, ""));
  for (let i = 1; i < ps.length; i++) {
    const w = ps[i];
    if (/^\d{3,4}$/.test(w) || (w.length >= 7 && /^\p{L}+$/u.test(w))) return w;
  }
  return null;
}

/** Monta uma aula do verbete: 3 a 6 passos de 2 a 3 frases. Devolve `null` se o texto for curto ou ruim demais. */
export function aulaDaWikipedia(tema: string, titulo: string, texto: string): Curso | null {
  const todas = frases(texto.slice(0, 12_000));
  if (todas.length < 6) return null;
  const grupos: string[][] = [];
  for (let i = 0; i < todas.length && grupos.length < 6; i += 3) grupos.push(todas.slice(i, i + 3));
  const vocab = [...new Set(todas.flatMap((f) => f.split(/\s+/).map((w) => w.replace(/^[("“']+|[)”"',.;:!?]+$/g, ""))).filter((w) => w.length >= 7 && /^\p{L}+$/u.test(w)))];
  const passos: Passo[] = [];
  grupos.forEach((g, gi) => {
    const alvoFrase = g.find((f) => lacuna(f)) ?? g[0];
    const certa = lacuna(alvoFrase);
    if (!certa) return;
    const outras = vocab.filter((w) => w.toLowerCase() !== certa.toLowerCase());
    const base = certa.length * 31 + gi * 7;
    const d1 = outras.length ? outras[base % outras.length] : "—";
    const d2 = outras.length > 1 ? outras[(base + 5 + outras.length / 2) % outras.length | 0] : "—";
    if (d1 === d2 || d1 === "—" || d2 === "—") return;
    const pos = (base + gi) % 3;
    const opcoes = [d1, d2];
    opcoes.splice(pos, 0, certa);
    const escondida = alvoFrase.replace(certa, "_____");
    passos.push({
      titulo: gi === 0 ? `O que é: ${titulo}` : `Parte ${gi + 1}`,
      fala: g.join(" "),
      quadro: g.map((f) => curto(f, 80)),
      pergunta: { texto: `Complete: “${escondida}”`, opcoes, certa: pos, porque: `No texto do verbete: “${alvoFrase}”` },
    });
  });
  if (passos.length < 3) return null;
  return { ...cabecalho(tema), titulo, resumo: `Montada a partir do verbete da Wikipédia, sem IA: ${curto(todas[0], 140)}`, minutos: Math.max(5, passos.length * 3), passos };
}

/* ------------------------------------------------------------ orquestração (navegador) */
export type AulaPronta = { curso: Curso; origem: "ia" | "wikipedia"; aviso?: string };

export async function montarAula(tema: string, sinal?: AbortSignal, opcoes: { semIA?: boolean } = {}): Promise<AulaPronta> {
  const limpo = tema.replace(/\s+/g, " ").trim().slice(0, 400);
  if (limpo.length < 2) throw new Error("Escreva o tema da aula.");
  const { cabecalhosIA, temIA } = await import("./conselho");
  let aviso: string | undefined;
  if (temIA() && !opcoes.semIA) {
    try {
      const res = await fetch("/api/fabrica", { method: "POST", signal: sinal, headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ tarefa: "aulaviva", dados: { tema: limpo } }) });
      const j: unknown = await res.json().catch(() => null);
      if (res.ok && typeof (j as { texto?: unknown })?.texto === "string") {
        const c = aulaDeJson((j as { texto: string }).texto, limpo);
        if (c) return { curso: c, origem: "ia" };
        aviso = "A IA respondeu fora do formato de aula; montei com a Wikipédia.";
      } else aviso = (typeof (j as { error?: unknown })?.error === "string" ? (j as { error: string }).error : "A IA não respondeu agora") + " Montei com a Wikipédia.";
    } catch {
      if (sinal?.aborted) throw new Error("Cancelado.");
      aviso = "Não consegui falar com a IA. Montei com a Wikipédia.";
    }
  }
  const { buscarNaWeb, lerPaginaWeb } = await import("./neural/web");
  for (const lang of ["pt", "en"] as const) {
    const achados = await buscarNaWeb(limpo, lang).catch(() => []);
    for (const r of achados.slice(0, 2)) {
      const pag = await lerPaginaWeb(r.url).catch(() => null);
      const c = pag && aulaDaWikipedia(limpo, r.titulo, pag.pagina.texto);
      if (c) return { curso: c, origem: "wikipedia", aviso: lang === "en" ? `${aviso ? `${aviso} ` : ""}Só achei o verbete em inglês.` : aviso };
    }
  }
  throw new Error(`Não achei material para uma aula sobre “${limpo}”.${temIA() ? "" : " Ligue uma IA (Conexões ou o aviso no chat) para eu montar a aula sobre qualquer assunto."}`);
}
