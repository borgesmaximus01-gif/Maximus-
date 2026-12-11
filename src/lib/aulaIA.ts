import { z } from "./zod";
import type { Curso } from "./aula";
import type { ModeId } from "./security";

/** Entende o pedido de aula em português: tema, nível, duração e foco. Tudo por regras, sem IA. */
export type PedidoAula = { tema: string; nivel: "basico" | "medio" | "graduacao" | "pos"; minutos: number; foco: string };

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function interpretarPedido(texto: string): PedidoAula {
  const bruto = texto.replace(/\s+/g, " ").trim().slice(0, 300);
  const n = semAcento(bruto);
  let nivel: PedidoAula["nivel"] = "graduacao";
  if (/\b(pos[- ]?graduacao|mestrado|doutorado|avancad[oa])\b/.test(n)) nivel = "pos";
  else if (/\b(ensino medio|vestibular|enem|colegio)\b/.test(n)) nivel = "medio";
  else if (/\b(basico|iniciante|do zero|introducao|crianca|fundamental)\b/.test(n)) nivel = "basico";
  const m = /(\d{1,3})\s*(min|minutos|h|hora|horas)\b/.exec(n);
  let minutos = 30;
  if (m) minutos = /^h/.test(m[2]) ? Number(m[1]) * 60 : Number(m[1]);
  minutos = Math.max(10, Math.min(90, minutos));
  const foco = /\b(prova|concurso|vestibular|enem|prova de|p1|p2)\b/.test(n) ? "preparar para prova" : /\b(pratic|exercicio|lista)\b/.test(n) ? "muita prática com exercícios" : /\b(intuic|visual|geometric)\b/.test(n) ? "intuição geométrica" : "compreensão profunda";
  const tema = bruto
    .replace(/^(?:por favor,?\s*)?(?:quero|queria|gostaria de|preciso|me)\s+(?:aprender|estudar|uma aula|que (?:voce )?me ensine|ensina(?:r)?)\s*(?:sobre|de|a|do|da)?\s*/i, "")
    .replace(/^(?:ensina(?:r)?|aula|curso)\s+(?:sobre|de|a|do|da)?\s*/i, "")
    .replace(/\b(?:nivel\s+)?(?:faculdade|universit[aá]ri[oa]|usp|gradua[cç][aã]o)\b/gi, "")
    .replace(/\b(?:em|de|com)?\s*\d{1,3}\s*(?:min|minutos|h|horas?)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "");
  return { tema: (tema || bruto).slice(0, 120), nivel, minutos, foco };
}

const NIVEL_TXT: Record<PedidoAula["nivel"], string> = {
  basico: "introdutório, sem pressupor conhecimento prévio",
  medio: "ensino médio / pré-vestibular",
  graduacao: "graduação em universidade de ponta (nível USP, primeiros anos), com rigor, demonstrações curtas e exercícios resolvidos",
  pos: "pós-graduação, com rigor técnico e referência à literatura",
};

export const PASSOS_MIN = 4;
export const PASSOS_MAX = 8;

export function mensagensDaAula(p: PedidoAula): { role: "system" | "user"; content: string }[] {
  const passos = Math.max(PASSOS_MIN, Math.min(PASSOS_MAX, Math.round(p.minutos / 6)));
  return [
    {
      role: "system",
      content:
        "Você é um professor universitário brasileiro, didático e rigoroso. Ensine como um bom curso de graduação: da intuição à definição formal, com exemplos numéricos resolvidos passo a passo e conferência do resultado. " +
        "Seja honesto: não invente teoremas, datas, estudos ou números; se não tiver certeza de um fato, não o inclua. Confira todas as contas antes de responder. Escreva em português do Brasil. " +
        "Responda SOMENTE com um objeto JSON válido, sem texto antes ou depois e sem cercas de código.",
    },
    {
      role: "user",
      content: `Monte uma aula sobre: "${p.tema}".
Nível: ${NIVEL_TXT[p.nivel]}. Duração: cerca de ${p.minutos} minutos. Foco: ${p.foco}.
Formato JSON exato:
{"titulo":"...","resumo":"uma frase","passos":[{"titulo":"...","fala":"1 a 2 frases de abertura, em voz de professor","explicacao":["parágrafo falado 1 (3 a 5 frases)","parágrafo 2","parágrafo 3"],"quadro":["ponto curto","ƒ fórmula (linhas de fórmula começam com 'ƒ ')"],"exemplo":{"enunciado":"...","resolucao":["passo 1","passo 2","passo 3","conferência"]},"pergunta":{"texto":"...","opcoes":["A","B","C","D"],"certa":0,"porque":"explicação do gabarito"}}]}
Regras: exatamente ${passos} passos, em ordem lógica (motivação, definições, propriedades, exemplos, aplicações). 3 parágrafos em "explicacao" por passo, cada um com 3 a 5 frases completas e naturais para serem FALADAS (evite listas e símbolos soltos; escreva "x ao quadrado"). "quadro" com 3 a 5 linhas. "pergunta" com 4 opções, "certa" é o índice (0 a 3) da correta, e as opções erradas devem representar erros comuns de alunos.`,
    },
  ];
}

const Pergunta = z.object({ texto: z.string().min(3).max(400), opcoes: z.array(z.string().min(1).max(200)).min(2).max(5), certa: z.number().int().min(0), porque: z.string().min(3).max(600) }).refine((p) => p.certa < p.opcoes.length);
const PassoZ = z.object({
  titulo: z.string().min(2).max(120),
  fala: z.string().min(5).max(700),
  explicacao: z.array(z.string().min(5).max(1500)).max(6).optional(),
  quadro: z.array(z.string().min(1).max(220)).min(1).max(8),
  exemplo: z.object({ enunciado: z.string().min(3).max(500), resolucao: z.array(z.string().min(1).max(400)).min(1).max(8) }).optional(),
  pergunta: Pergunta,
});
const CursoZ = z.object({ titulo: z.string().min(3).max(140), resumo: z.string().max(300).optional(), passos: z.array(PassoZ).min(2).max(PASSOS_MAX + 2) });

/** Extrai o primeiro objeto JSON do texto do modelo e o valida. Devolve null se não for uma aula utilizável. */
export function lerCursoJson(texto: string, p: PedidoAula, modo: ModeId = "estudos"): Curso | null {
  const ini = texto.indexOf("{");
  const fim = texto.lastIndexOf("}");
  if (ini < 0 || fim <= ini) return null;
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto.slice(ini, fim + 1));
  } catch {
    return null;
  }
  const r = CursoZ.safeParse(bruto);
  if (!r.success) return null;
  const id = `ia-${semAcento(p.tema).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 22) || "aula"}`;
  return {
    id,
    titulo: r.data.titulo,
    resumo: r.data.resumo ?? `Aula sobre ${p.tema}.`,
    modo,
    professor: "aurelio",
    nivel: p.nivel === "basico" || p.nivel === "medio" ? undefined : "graduacao",
    geradoPorIA: true,
    minutos: p.minutos,
    tags: [],
    fontes: [],
    passos: r.data.passos.map((s) => ({ titulo: s.titulo, fala: s.fala, explicacao: s.explicacao, quadro: s.quadro, exemplo: s.exemplo, pergunta: s.pergunta })),
  };
}
