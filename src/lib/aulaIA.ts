import { Aula as AulaZ, DISCIPLINAS, NIVEIS, type AulaVerificada } from "./aulaUni";
import { paraFala } from "./fala";
import type { Curso, Passo } from "./aula";
import type { ModeId } from "./security";

/**
 * Ponte entre as peças da aula:
 *  - entende o pedido livre do aluno em português (tema, disciplina, nível, duração);
 *  - converte a aula gerada pela IA (`AulaVerificada`, com exercícios conferidos) no mesmo formato `Curso` das aulas
 *    escritas à mão, para que uma única sala de aula toque todas.
 */
export type PedidoLivre = {
  tema: string;
  disciplina: (typeof DISCIPLINAS)[number];
  nivel: (typeof NIVEIS)[number];
  minutos: number;
  foco: string;
};

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const DISCIPLINA_POR_PALAVRA: [(typeof DISCIPLINAS)[number], RegExp][] = [
  ["Matemática", /\b(calculo|limite|derivad|integra|algebra|matriz|matrizes|vetor|geometria|trigonometria|equac|probabilidade|estatistica|logica|conjunto|numero|teorema|funcao)/],
  ["Física", /\b(fisica|newton|cinematica|termodinamica|eletromagnet|optica|ondas|quantica|relatividade|mecanica|energia cinetica)/],
  ["Química", /\b(quimica|estequiometria|molecula|atomo|reacao|equilibrio quimico|organica|acido|ligacao quimica|tabela periodica)/],
  ["Biologia", /\b(biologia|celula|genetica|dna|rna|evolucao|ecologia|fotossintese|mitose|meiose|proteina|enzima)/],
  ["Computação", /\b(algoritmo|programacao|computacao|estrutura de dados|grafo|banco de dados|redes de computadores|sistema operacional|complexidade|recursao|python|java)/],
  ["Economia e finanças", /\b(economia|microeconomia|macroeconomia|oferta|demanda|inflacao|juros|financas|mercado|elasticidade|pib)/],
  ["História", /\b(historia|revolucao|imperio|guerra|idade media|colonial|republica)/],
  ["Filosofia", /\b(filosofia|etica|metafisica|epistemologia|kant|platao|aristoteles)/],
  ["Direito", /\b(direito|contrato|constitucional|penal|civil|tributario|processo)/],
  ["Língua portuguesa", /\b(gramatica|portugues|redacao|literatura|sintaxe|ortografia)/],
  ["Medicina e saúde", /\b(medicina|anatomia|fisiologia|farmacologia|patologia|saude|doenca)/],
];

export const adivinharDisciplina = (tema: string): (typeof DISCIPLINAS)[number] => {
  const n = semAcento(tema);
  return DISCIPLINA_POR_PALAVRA.find(([, r]) => r.test(n))?.[0] ?? "Outra";
};

/** Entende o pedido de aula em português. Tudo por regras, sem IA. */
export function interpretarPedido(texto: string): PedidoLivre {
  const bruto = texto.replace(/\s+/g, " ").trim().slice(0, 300);
  const n = semAcento(bruto);
  let nivel: PedidoLivre["nivel"] = "graduação (início)";
  if (/\b(pos[- ]?graduacao|mestrado|doutorado)\b/.test(n)) nivel = "pós-graduação";
  else if (/\b(avancad[oa]|graduacao avancada|ultimos anos)\b/.test(n)) nivel = "graduação (avançado)";
  const m = /(\d{1,3})\s*(min|minutos|h|hora|horas)\b/.exec(n);
  let minutos = 30;
  if (m) minutos = /^h/.test(m[2]) ? Number(m[1]) * 60 : Number(m[1]);
  minutos = Math.max(10, Math.min(90, minutos));
  const foco = /\b(prova|concurso|vestibular|enem|p1|p2)\b/.test(n) ? "preparar para prova" : /\b(pratic|exercicio|lista)\b/.test(n) ? "muita prática com exercícios" : /\b(intuic|visual|geometric)\b/.test(n) ? "intuição geométrica" : "compreensão profunda";
  const tema = bruto
    .replace(/^(?:por favor,?\s*)?(?:quero|queria|gostaria de|preciso|me)\s+(?:aprender|estudar|uma aula|que (?:voce )?me ensine|ensina(?:r)?)\s*(?:sobre|de|a|do|da)?\s*/i, "")
    .replace(/^(?:ensina(?:r)?|aula|curso)\s+(?:sobre|de|a|do|da)?\s*/i, "")
    .replace(/\b(?:nivel\s+)?(?:faculdade|universit[aá]ri[oa]|usp|gradua[cç][aã]o|p[oó]s-?gradua[cç][aã]o)\b/gi, "")
    .replace(/\b(?:em|de|com)?\s*\d{1,3}\s*(?:min|minutos|h|horas?)\b/gi, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,.-]+|[\s,.-]+$/g, "");
  const limpo = (tema || bruto).slice(0, 200);
  return { tema: limpo.length >= 3 ? limpo : bruto.slice(0, 200), disciplina: adivinharDisciplina(bruto), nivel, minutos, foco };
}

const MODO_DA_DISCIPLINA: Partial<Record<(typeof DISCIPLINAS)[number], ModeId>> = { "Economia e finanças": "financas", "Medicina e saúde": "estudos" };

/** Quebra um texto em parágrafos/frases que o professor fala de uma vez (3 frases por bloco). */
export function blocos(texto: string, frasesPorBloco = 3): string[] {
  const out: string[] = [];
  for (const par of texto.split(/\n{2,}|\n/).map((p) => p.trim()).filter(Boolean)) {
    const fr = par.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú"“$])/);
    for (let i = 0; i < fr.length; i += frasesPorBloco) out.push(fr.slice(i, i + frasesPorBloco).join(" "));
  }
  return out;
}

/** Passos da resolução: uma linha por passo; se vier em texto corrido, uma frase por passo. */
export function passosDaResolucao(texto: string): string[] {
  const linhas = texto.split(/\n+/).map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s+/, "").trim()).filter(Boolean);
  if (linhas.length >= 2) return linhas.slice(0, 8);
  const fr = (linhas[0] ?? texto).split(/(?<=[.!?])\s+(?=[A-ZÀ-Ú"“$])/).map((s) => s.trim()).filter(Boolean);
  return fr.slice(0, 8);
}

/** Aula da IA → Curso. Cada seção vira um passo; os exercícios conferidos viram as perguntas (um por seção, sobra vira prática). */
export function cursoDeAula(a: AulaVerificada, minutos = 30): Curso {
  const exs = a.exercicios;
  const passos: Passo[] = a.secoes.map((s, i) => {
    const falas = blocos(s.fala);
    const ex = exs[i];
    return {
      titulo: s.titulo,
      fala: falas[0] ?? s.fala,
      explicacao: falas.slice(1),
      quadro: s.quadro,
      exemplo: s.exemplo ? { enunciado: s.exemplo.enunciado, resolucao: passosDaResolucao(s.exemplo.resolucao) } : undefined,
      pergunta: ex ? { texto: ex.enunciado, opcoes: ex.opcoes, certa: ex.certa, porque: ex.resolucao, verificado: ex.verificado } : undefined,
    };
  });
  exs.slice(a.secoes.length).forEach((ex, k) =>
    passos.push({
      titulo: `Prática ${k + 1}`,
      fala: "Agora é a sua vez. Resolva com calma, sem pressa, e depois confira a resolução completa.",
      quadro: ["Leia o enunciado duas vezes.", "Resolva no papel antes de olhar as alternativas.", "Confira a resolução e o raciocínio, não só o resultado."],
      pergunta: { texto: ex.enunciado, opcoes: ex.opcoes, certa: ex.certa, porque: ex.resolucao, verificado: ex.verificado },
    }),
  );
  const fecho = [...a.erros_comuns.map((e) => `Erro comum: ${e}`), ...a.objetivos.slice(0, 2).map((o) => `Objetivo: ${o}`)].slice(0, 6);
  passos.push({
    titulo: "Síntese e erros comuns",
    fala: a.sintese,
    quadro: fecho.length ? fecho : [a.sintese.slice(0, 160)],
  });
  const slug = semAcento(a.titulo).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 20) || "aula";
  return {
    id: `ia-${slug}`,
    titulo: a.titulo,
    resumo: `${a.disciplina} · ${a.nivel}. ${a.objetivos[0] ?? ""}`.trim().slice(0, 240),
    modo: MODO_DA_DISCIPLINA[a.disciplina as (typeof DISCIPLINAS)[number]] ?? "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    geradoPorIA: true,
    minutos,
    tags: [],
    fontes: [],
    passos,
  };
}

/** Lê uma aula guardada no navegador (dado não confiável): revalida o formato antes de usar. */
export function lerGuardada(x: unknown): AulaVerificada | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const exs = Array.isArray(o.exercicios) ? (o.exercicios as Record<string, unknown>[]) : [];
  const base = { ...o, exercicios: exs.map((e) => ({ enunciado: e.enunciado, opcoes: e.opcoes, certa: e.certa, resolucao: e.resolucao })) };
  delete (base as Record<string, unknown>).relatorio;
  const r = AulaZ.safeParse(base);
  if (!r.success) return null;
  const ver = exs.map((e) => e.verificado === true);
  return { ...r.data, exercicios: r.data.exercicios.map((e, i) => ({ ...e, verificado: ver[i] ?? false })), relatorio: { gerados: exs.length, confirmados: ver.filter(Boolean).length, descartados: 0, naoConferidos: ver.filter((v) => !v).length } };
}

/** Texto do passo para a voz: tira Markdown/LaTeX e troca símbolos por palavras. */
export const falaDoTexto = (t: string) => paraFala(t, 900);
