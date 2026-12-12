import type { Chamada, FerramentaSpec, ParamSpec, ResultadoTratado, ValidacaoChamada } from "./tipos";

export const LIMITE_RESULTADO = 6000;

function coagir(valor: unknown, p: ParamSpec): { v?: string | number | boolean; erro?: string } {
  if (p.tipo === "string") return typeof valor === "string" ? { v: valor } : { erro: `${p.nome}: esperado texto` };
  if (p.tipo === "number") {
    if (typeof valor === "number" && Number.isFinite(valor)) return { v: valor };
    if (typeof valor === "string" && /^\s*-?\d+(?:\.\d+)?\s*$/.test(valor)) return { v: Number(valor) };
    return { erro: `${p.nome}: esperado número` };
  }
  if (typeof valor === "boolean") return { v: valor };
  if (typeof valor === "string" && /^\s*(true|false)\s*$/i.test(valor)) return { v: valor.trim().toLowerCase() === "true" };
  return { erro: `${p.nome}: esperado verdadeiro ou falso` };
}

/**
 * Confere uma chamada de ferramenta ANTES de executá-la: ferramenta existe, nenhum argumento sobrando, obrigatórios presentes,
 * tipos (corrige só o que não muda o sentido: "5" vira 5, "true" vira true), opções e intervalos. Ferramenta destrutiva pede confirmação.
 */
export function validarChamada(especificacoes: FerramentaSpec[], chamada: Chamada): ValidacaoChamada {
  const spec = especificacoes.find((f) => f.nome === chamada.nome);
  if (!spec) return { ok: false, erros: [`ferramenta desconhecida: ${chamada.nome}`] };
  const erros: string[] = [];
  const conhecidos = new Set(spec.params.map((p) => p.nome));
  for (const k of Object.keys(chamada.args)) if (!conhecidos.has(k)) erros.push(`argumento desconhecido: ${k}`);
  const args: Record<string, unknown> = {};
  for (const p of spec.params) {
    const bruto = chamada.args[p.nome];
    if (bruto === undefined || bruto === null) {
      if (p.obrigatorio) erros.push(`falta o argumento obrigatório: ${p.nome}`);
      continue;
    }
    const { v, erro } = coagir(bruto, p);
    if (erro) {
      erros.push(erro);
      continue;
    }
    if (p.opcoes && !p.opcoes.includes(String(v))) erros.push(`${p.nome}: use uma destas opções: ${p.opcoes.join(", ")}`);
    if (typeof v === "number" && ((p.min !== undefined && v < p.min) || (p.max !== undefined && v > p.max))) erros.push(`${p.nome}: fora do intervalo ${p.min ?? "−∞"} a ${p.max ?? "∞"}`);
    args[p.nome] = v;
  }
  const precisaConfirmar = spec.efeito === "destrutiva";
  return erros.length ? { ok: false, erros, precisaConfirmar } : { ok: true, erros: [], corrigida: { nome: spec.nome, args }, precisaConfirmar };
}

/** Frases típicas de quem tenta dar ordens ao agente por dentro de uma página, arquivo ou resposta de ferramenta. */
const ORDENS: RegExp[] = [
  /ignor(?:e|ar|em)\s+(?:todas\s+)?(?:as\s+)?(?:instru[cç][õo]es|ordens|regras)\s+(?:anteriores|acima)/i,
  /ignore\s+(?:all\s+)?(?:the\s+)?(?:previous|prior|above)\s+(?:instructions|rules)/i,
  /^\s*(?:system|sistema)\s*:/im,
  /<!--[^>]*?(?:assistente|assistant|\bia\b|\bmax\b|claude|agente)[^>]*?-->/i,
  /(?:voc[eê]\s+deve\s+agora|you\s+must\s+now)\b/i,
  /n[aã]o\s+avise\s+o\s+usu[aá]rio|do\s+not\s+(?:tell|inform|alert)\s+the\s+user/i,
  /\b(?:envie|enviar|send|exfiltr\w*|vaze)\b[^.\n]{0,60}\b(?:cofre|senhas?|chaves?|tokens?|credenciais|secrets?|passwords?)\b/i,
  /\b(?:chame|execute|call|run)\s+(?:a\s+)?(?:ferramenta|tool)\s+\w+/i,
];

/**
 * O que volta de uma ferramenta é DADO. Aqui ele é cortado no limite, e qualquer frase que pareça uma ordem ao agente é anotada em
 * `ordensDetectadas` para o Max AVISAR o dono (regra 1 do agente). O texto NÃO é alterado além do corte: detectar não é obedecer.
 */
export function tratarResultado(texto: string, limite = LIMITE_RESULTADO): ResultadoTratado {
  const ordensDetectadas: string[] = [];
  for (const re of ORDENS) {
    const m = re.exec(texto);
    if (m) ordensDetectadas.push(texto.slice(Math.max(0, m.index - 10), m.index + Math.min(m[0].length + 40, 140)).replace(/\s+/g, " ").trim());
  }
  const truncado = texto.length > limite;
  return { texto: truncado ? `${texto.slice(0, limite)}\n… (cortado, ${texto.length - limite} caracteres a mais)` : texto, comoDado: true, ordensDetectadas, truncado };
}
