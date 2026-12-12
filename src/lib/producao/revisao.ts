import type { Cue } from "../legendas";
import { contarPalavras } from "../fabrica/texto";
import { PLATAFORMAS, avaliarRoteiro, type Plataforma } from "../fabrica/roteiro";
import { detectarIdioma, linhasDeOutroIdioma, type Idioma } from "./idiomas";
import { parecido, type Fonte } from "./pesquisa";

/**
 * Revisão automática de uma versão. Ela aponta problemas e bloqueia o que é objetivamente errado;
 * quem aprova é você (a aprovação é um passo manual no registro de versões). Nada aqui garante direitos autorais nem verdade dos fatos.
 */

export type Gravidade = "bloqueio" | "aviso";
export type Achado = { gravidade: Gravidade; codigo: string; msg: string };
export type Revisao = { achados: Achado[]; bloqueios: number; avisos: number; aprovavel: boolean };

/** Promessas de renda ou resultado garantido, nos três idiomas. */
const PROMESSAS: RegExp[] = [
  /\b(ganhe|ganhar|ganhando|fature|faturar|lucre)\b[^.!?\n]{0,40}\b(r\$|mil|milh|por (dia|mês|mes|semana)|dinheiro|renda)/i,
  /\b(renda|dinheiro|lucro)\s+(garantid|fácil|facil|certo|passiv)/i,
  /\b(resultado|retorno|lucro)s?\s+garantid/i,
  /\bfic(ar|ue)\s+rico\b/i,
  /\b(earn|make|making)\b[^.!?\n]{0,40}(\$|usd|per (day|week|month)|a (day|week|month)|thousand|million)/i,
  /\bguaranteed\s+(results?|income|profit|returns?)\b/i,
  /\b(get|become|getting)\s+rich\b|\bpassive income\b/i,
  /\b(gana|ganar|ganando|factura|facturar)\b[^.!?\n]{0,40}(\$|€|usd|mil|millones|por (día|dia|semana|mes)|dinero)/i,
  /\b(resultados?|ingresos?|ganancias?)\s+garantizad/i,
  /\bhazte\s+rico\b|\bingresos\s+pasivos\b/i,
];

const TERMOS_FALSOS = [/\bsó hoje\b/i, /\bonly today\b/i, /\bsolo hoy\b/i, /\búltimas? vagas?\b/i, /\blast spots?\b/i, /\búltimas plazas\b/i];

const CTA: Record<Idioma, RegExp> = {
  pt: /(salve|siga|compartilh|comente|baixe|clique|acesse|link|envie|responda|inscreva|assine|fale|curta)/i,
  en: /(save|follow|share|comment|download|click|visit|link|send|reply|subscribe|like|watch)/i,
  es: /(guarda|sigue|comparte|comenta|descarga|haz clic|visita|enlace|env[ií]a|responde|suscr[ií]be|dale|mira)/i,
};

const MAX_CHARS_LINHA = 42;
const MAX_CPS = 20;

export type EntradaRevisao = {
  idioma: Idioma;
  linhas: readonly string[];
  plataforma: Plataforma;
  duracaoAlvo: number;
  cues: readonly Cue[];
  /** fontes da ideia: o roteiro não pode copiar os títulos nem os resumos delas */
  fontes?: readonly Fonte[];
  /** trechos de terceiros que você tem em mãos, só para conferir cópia (não são guardados) */
  textosDeTerceiros?: readonly string[];
  /** resultado da validação da ideia; ideia não validada gera aviso (não bloqueio: a decisão de produzir é sua) */
  veredito?: "validada" | "parcial" | "fraca";
};

/** Maior sequência de `n` palavras iguais entre o roteiro e um texto de terceiros, como fração das janelas do roteiro. */
export function sobreposicao(roteiro: string, outro: string, n = 6): number {
  const w = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").match(/[a-z0-9]+/g) ?? [];
  const a = w(roteiro);
  const b = w(outro);
  if (a.length < n || b.length < n) return 0;
  const janelas = new Set<string>();
  for (let i = 0; i + n <= b.length; i++) janelas.add(b.slice(i, i + n).join(" "));
  let achou = 0;
  const total = a.length - n + 1;
  for (let i = 0; i < total; i++) if (janelas.has(a.slice(i, i + n).join(" "))) achou++;
  return achou / total;
}

export function revisar(e: EntradaRevisao): Revisao {
  const achados: Achado[] = [];
  const add = (gravidade: Gravidade, codigo: string, msg: string) => achados.push({ gravidade, codigo, msg });
  const linhas = e.linhas.map((l) => l.trim()).filter(Boolean);
  const texto = linhas.join("\n");

  if (!linhas.length) add("bloqueio", "vazio", "A versão não tem texto.");

  // idioma: cada versão é de um idioma só
  const det = detectarIdioma(texto);
  if (det.idioma && det.idioma !== e.idioma) add("bloqueio", "idioma", `O texto parece estar em outro idioma (${det.idioma}), mas esta versão é ${e.idioma}. Cada versão usa um idioma só.`);
  else if (!det.idioma && det.palavras >= 12) add("aviso", "idioma-incerto", "Não deu para confirmar o idioma do texto pelas palavras. Releia e confira.");
  for (const x of linhasDeOutroIdioma(linhas, e.idioma).slice(0, 5)) add("bloqueio", "idioma-linha", `A linha ${x.n} parece estar em outro idioma (${x.idioma}): "${x.linha.slice(0, 60)}".`);

  // lacunas e marcações não resolvidas
  const lacunas = texto.match(/\[[^\]]{1,80}\]/g);
  if (lacunas) add("bloqueio", "lacuna", `Há ${lacunas.length} lacuna(s) entre colchetes para preencher antes de gravar: ${lacunas.slice(0, 3).join(", ")}.`);

  // promessas e escassez falsa
  for (const re of PROMESSAS) {
    const m = re.exec(texto);
    if (m) {
      add("bloqueio", "promessa", `Promessa de ganho ou resultado garantido ("${m[0].slice(0, 50)}"). Troque por o que a pessoa realmente aprende ou recebe.`);
      break;
    }
  }
  if (TERMOS_FALSOS.some((re) => re.test(texto))) add("aviso", "escassez", "Há linguagem de escassez (\"só hoje\", \"últimas vagas\"). Só use se for verdade e verificável.");

  // números sem fonte (porcentagens e valores soltos)
  const nums = texto.match(/\b\d{1,3}(?:[.,]\d+)?\s?%/g);
  if (nums && !(e.fontes && e.fontes.length)) add("aviso", "numero-sem-fonte", `O texto cita porcentagens (${nums.slice(0, 3).join(", ")}) e a ideia não tem fonte registrada.`);

  // tamanho e estrutura
  const av = avaliarRoteiro(linhas, e.duracaoAlvo, e.plataforma);
  if (av.segundos > PLATAFORMAS[e.plataforma].maxS) add("bloqueio", "limite", `A narração estimada (${Math.round(av.segundos)} s) passa do limite de ${PLATAFORMAS[e.plataforma].maxS} s desta plataforma.`);
  else if (av.status === "longo") add("aviso", "longo", `A narração passa do tempo escolhido em ${Math.round(av.segundos - e.duracaoAlvo)} s.`);
  else if (av.status === "curto") add("aviso", "curto", "A narração está mais curta que o tempo escolhido.");
  const primeira = linhas[0] ?? "";
  if (contarPalavras(primeira) > 16) add("aviso", "gancho", "A abertura tem mais de 16 palavras; prenda a atenção em até 3 segundos.");
  const ultima = linhas[linhas.length - 1] ?? "";
  if (linhas.length > 2 && !CTA[e.idioma].test(ultima)) add("aviso", "cta", "Falta um pedido claro no final (salvar, comentar, seguir).");

  if (e.veredito && e.veredito !== "validada") add("aviso", "ideia-nao-validada", `A ideia está com validação "${e.veredito}": falta evidência (fontes, data, demanda ou ângulo próprio).`);

  // legendas
  const cues = [...e.cues];
  if (!cues.length) add("bloqueio", "sem-legenda", "Não há legendas para esta versão.");
  const longas = cues.filter((c) => c.texto.length > MAX_CHARS_LINHA * 2).length;
  if (longas) add("aviso", "legenda-longa", `${longas} legenda(s) passam de ${MAX_CHARS_LINHA * 2} caracteres (duas linhas).`);
  const rapidas = cues.filter((c) => c.fim - c.ini > 0 && c.texto.length / (c.fim - c.ini) > MAX_CPS).length;
  if (rapidas) add("aviso", "legenda-rapida", `${rapidas} legenda(s) passam de ${MAX_CPS} caracteres por segundo e ficam difíceis de ler.`);
  for (let i = 1; i < cues.length; i++) {
    if (cues[i].ini < cues[i - 1].fim - 0.001) {
      add("bloqueio", "legenda-sobreposta", `A legenda ${i + 1} começa antes de a anterior terminar.`);
      break;
    }
  }

  // originalidade: cópia de títulos, resumos e textos de terceiros fornecidos
  for (const f of e.fontes ?? []) {
    if (parecido(texto, f.titulo) >= 0.6 && contarPalavras(f.titulo) >= 4) add("bloqueio", "copia-titulo", `O texto repete o título da fonte "${f.titulo.slice(0, 50)}".`);
  }
  for (const t of e.textosDeTerceiros ?? []) {
    const s = sobreposicao(texto, t);
    if (s >= 0.15) add("bloqueio", "copia", `${Math.round(s * 100)}% das sequências de 6 palavras do roteiro aparecem num texto de terceiros que você forneceu. Reescreva com as suas palavras.`);
    else if (s > 0) add("aviso", "copia-parcial", `Há trechos de 6 palavras iguais a um texto de terceiros (${Math.round(s * 100)}%). Confira se não é cópia.`);
  }
  if (!(e.textosDeTerceiros && e.textosDeTerceiros.length)) add("aviso", "originalidade-nao-verificada", "A cópia de textos de terceiros só é conferida contra o que você colar em \"Conferir originalidade\". Sem isso, a originalidade não foi verificada.");

  const bloqueios = achados.filter((a) => a.gravidade === "bloqueio").length;
  return { achados, bloqueios, avisos: achados.length - bloqueios, aprovavel: bloqueios === 0 };
}
