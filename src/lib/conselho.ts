import { z } from "./zod";
import { PROVEDORES, PROV_IDS, SEM_CHAVE, baseEChave, cabecalhosCerebro, cerebroDosCabecalhos, extraRaciocinio, lerCerebro, type ProvedorId } from "./cerebroia";
import { lerCatalogoSalvo, vivosOrdenados } from "./catalogoVivo";
import { lerRegistro, ordenarPorCompetencia, type Registro } from "./cognicao/competencia";
import { somarRegistros } from "./aprendizado/traces";
import medidas from "./competencias-medidas.json";
import { classificarTarefa, familia, type Tarefa } from "./modelos";

/** Competências medidas por avaliação real (npm run avaliar). Vazio até alguém medir: então a ordem é a de sempre, pelo nome e tamanho. */
const REGISTRO_MEDIDO = lerRegistro(medidas);
import { conversarEmFluxo, llmConfig, type Cfg } from "./llmstream";
import { comAmostragem, perfilDe } from "./parametros";
import { montarTrio1T } from "./trio1t";
import { H_REGIME, lerRegime } from "./regime";

/**
 * Conselho de IAs: vários modelos (Nemotron, Kimi, Ling, GPT-OSS, Gemini…) respondem à mesma pergunta ao mesmo tempo
 * e o "juiz" (o modelo principal) lê todas as respostas, confere o que divergir e escreve UMA resposta final.
 * Cada provedor usa a sua própria chave grátis (sem cartão). As chaves ficam só no navegador (`maximus.conselho.v1`),
 * viajam num único cabeçalho por requisição e o servidor só as repassa aos provedores, sem guardar nem registrar.
 */
export const H_CONSELHO = "x-maximus-conselho";
export const MAX_MEMBROS = 6;

const PROVS = PROV_IDS;
export const MAX_RESERVAS = 3;
const modeloRe = /^[A-Za-z0-9@._:/-]{1,80}$/;
const chaveRe = /^[\x21-\x7e]{8,200}$/;
const Membro = z.object({ p: z.enum(PROVS), m: z.string().regex(modeloRe) }).strict();
export type Membro = z.infer<typeof Membro>;
const chave = () => z.string().regex(chaveRe).optional();
const Chaves = z.object({ openrouter: chave(), nvidia: chave(), groq: chave(), gemini: chave(), cloudflare: chave(), mistral: chave(), kaggle: chave(), aberta: chave() }).strict();
export type Chaves = z.infer<typeof Chaves>;

/** O que o navegador guarda. */
export const Conselho = z.object({ chaves: Chaves, membros: z.array(Membro).min(1).max(MAX_MEMBROS), juiz: Membro.optional(), sempre: z.boolean(), debate: z.boolean().optional(), /** escolhe as vozes pela tarefa da pergunta */ rotear: z.boolean().optional(), /** inclui sozinho os melhores modelos grátis novos que o catálogo achar */ auto: z.boolean().optional() }).strict();
export type Conselho = z.infer<typeof Conselho>;

/** O que viaja no cabeçalho (nomes curtos para caber). */
const Corpo = z.object({ k: Chaves, m: z.array(z.tuple([z.enum(PROVS), z.string().regex(modeloRe)])).min(1).max(MAX_MEMBROS), j: z.tuple([z.enum(PROVS), z.string().regex(modeloRe)]).optional(), s: z.union([z.literal(0), z.literal(1)]), d: z.union([z.literal(0), z.literal(1)]).optional(), a: z.union([z.literal(0), z.literal(1)]).optional(), r: z.array(z.tuple([z.enum(PROVS), z.string().regex(modeloRe)])).max(MAX_RESERVAS).optional() }).strict();

/** Ordem de preferência para "montar o conselho completo": o principal primeiro, depois os maiores e os mais rápidos. */
export const PREFERIDOS: Membro[] = [
  { p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-ultra-550b-a55b" },
  { p: "openrouter", m: "inclusionai/ling-2.6-1t:free" },
  { p: "openrouter", m: "moonshotai/kimi-k2:free" },
  { p: "nvidia", m: "deepseek-ai/deepseek-v4-pro-0813" },
  { p: "groq", m: "openai/gpt-oss-120b" },
  { p: "nvidia", m: "openai/gpt-oss-120b" },
  { p: "openrouter", m: "openai/gpt-oss-120b:free" },
  { p: "nvidia", m: "moonshotai/kimi-k2-instruct" },
  { p: "gemini", m: "gemini-flash-latest" },
  { p: "nvidia", m: "moonshotai/kimi-k3" },
  { p: "nvidia", m: "moonshotai/kimi-k2-thinking" },
  { p: "openrouter", m: "nvidia/nemotron-3-super-120b-a12b:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-super-120b-a12b" },
  { p: "cloudflare", m: "@cf/openai/gpt-oss-120b" },
  { p: "kaggle", m: "gpt-oss-20b" },
  { p: "mistral", m: "mistral-large-latest" },
  { p: "cloudflare", m: "@cf/moonshotai/kimi-k2.5" },
  { p: "groq", m: "openai/gpt-oss-20b" },
  { p: "aberta", m: "openai" },
];

/** O mesmo modelo por dois provedores não acrescenta uma voz nova. */
const mesmoModelo = (m: string) => m.replace(/:free$/, "").replace(/^@cf\//, "");

/** Conselho completo com as chaves que há: até 6 vozes, sem repetir o mesmo modelo. */
export function montarCompleto(chaves: Chaves): Membro[] {
  const vistos = new Set<string>();
  const r: Membro[] = [];
  for (const c of PREFERIDOS) {
    if (!chaves[c.p] || vistos.has(mesmoModelo(c.m))) continue;
    vistos.add(mesmoModelo(c.m));
    r.push(c);
    if (r.length >= MAX_MEMBROS) break;
  }
  return r;
}

export function rotuloDe(p: ProvedorId, modelo: string): string {
  const s = (PROVEDORES[p].sugestoes as readonly { id: string; rotulo: string }[]).find((x) => x.id === modelo);
  return (s?.rotulo ?? modelo.split("/").pop() ?? modelo).slice(0, 40);
}

/* ------------------------------------------------------------ armazenamento (navegador) */
const CHAVE_LS = "maximus.conselho.v1";

export function lerConselho(): Conselho | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const p = Conselho.safeParse(JSON.parse(localStorage.getItem(CHAVE_LS) ?? "null"));
    if (!p.success) return null;
    return membrosComChave(p.data).length ? p.data : null;
  } catch {
    return null;
  }
}
export function salvarConselho(c: Conselho): boolean {
  const p = Conselho.safeParse(c);
  if (!p.success || !membrosComChave(p.data).length) return false;
  localStorage.setItem(CHAVE_LS, JSON.stringify(p.data));
  return true;
}
export function removerConselho() {
  try {
    localStorage.removeItem(CHAVE_LS);
  } catch {
    /* ignore */
  }
}

/** Só entra no conselho quem tem chave do próprio provedor, sem repetir. */
export function membrosComChave(c: Conselho): Membro[] {
  const vistos = new Set<string>();
  return c.membros.filter((m) => {
    const k = `${m.p}|${m.m}`;
    if (!c.chaves[m.p] || vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

/** Cabeçalho do conselho a partir do que está salvo; `so` restringe a alguns membros (usado pela bateria de testes). */
/**
 * Reservas para o fallback: modelos que o usuário NÃO escolheu mas que são dos provedores que ele já usa (então nenhuma chave extra viaja).
 * Entram quando uma voz falha (limite grátis, modelo fora do ar). Vêm do catálogo vivo (se houver) e da lista de preferidos.
 */
export function reservasDe(c: Conselho, ms: Membro[], vivos: Membro[] = []): Membro[] {
  const usados = new Set(ms.map((m) => mesmoModelo(m.m)));
  const provs = new Set(ms.map((m) => m.p));
  const r: Membro[] = [];
  for (const x of [...vivos, ...PREFERIDOS]) {
    if (!provs.has(x.p) || !c.chaves[x.p] || usados.has(mesmoModelo(x.m))) continue;
    usados.add(mesmoModelo(x.m));
    r.push(x);
    if (r.length >= MAX_RESERVAS) break;
  }
  return r;
}

export function cabecalhoDoConselho(c: Conselho, so?: { membros?: Membro[]; juiz?: Membro; sempre?: boolean; debate?: boolean; reservas?: Membro[] }): Record<string, string> {
  const todos = membrosComChave(c);
  const ms = so?.membros ? todos.filter((m) => so.membros!.some((x) => x.p === m.p && x.m === m.m)) : todos;
  if (!ms.length) return {};
  const alvo = so?.juiz ?? c.juiz;
  const juiz = alvo && ms.some((m) => m.p === alvo.p && m.m === alvo.m) ? alvo : ms[0];
  const k: Chaves = {};
  for (const m of ms) k[m.p] = c.chaves[m.p];
  const reservas = so?.membros ? [] : (so?.reservas ?? reservasDe(c, ms, vivosOrdenados(lerCatalogoSalvo(), new Set(ms.map((m) => m.p)))));
  const corpo = { k, m: ms.map((m) => [m.p, m.m]), j: [juiz.p, juiz.m], s: (so?.sempre ?? c.sempre) ? 1 : 0, d: (so?.debate ?? c.debate) ? 1 : 0, a: c.rotear && !so?.membros ? 1 : 0, r: reservas.map((m) => [m.p, m.m]) };
  return { [H_CONSELHO]: JSON.stringify(corpo) };
}

/** Cabeçalhos de IA de qualquer pedido: o conselho, se houver; senão o cérebro de um modelo só; senão nada. */
export function cabecalhosIA(): Record<string, string> {
  const c = lerConselho();
  const regime = lerRegime();
  return { ...(c ? cabecalhoDoConselho(c) : cabecalhosCerebro()), ...(regime === "inteligente" ? {} : { [H_REGIME]: regime }) };
}
/** Há alguma IA externa configurada neste aparelho (conselho ou um modelo só)? */
export const temIA = () => lerConselho() !== null || lerCerebro() !== null;
/** Só existe a IA aberta (sem chave) que o app liga sozinho: nada que o dono tenha colado. Um motor local escolhido por ele tem preferência sobre ela. */
export const soIaAberta = () => lerCerebro() === null && (lerConselho()?.membros.every((m) => m.p === "aberta") ?? true);

/* ------------------------------------------------------------ servidor */
export type Voz = { rotulo: string; cfg: Cfg; key: string; /** provedor e modelo reais, para dizer a quem respondeu */ p: ProvedorId; m: string };
export type ConselhoServidor = { vozes: Voz[]; juiz: Voz; sempre: boolean; /** segunda rodada: cada modelo lê os outros e revisa */ debate: boolean; /** entram no lugar de uma voz que falhar */ reservas: Voz[]; /** escolhe as vozes pela tarefa */ rotear: boolean; /** modelo leve para perguntas simples; só no conselho do ambiente */ auxiliar?: Voz; /** "ambiente": montado sozinho a partir das chaves do servidor */ origem?: "ambiente" };

/** "provedor · modelo": o nome real que aparece para o usuário (nunca o apelido). */
export const nomeReal = (v: { p: ProvedorId; m: string }) => `${v.p} · ${v.m}`;

const voz = (p: ProvedorId, m: string, chave: string): Voz | null => {
  const bc = baseEChave(p, chave);
  return bc ? { rotulo: rotuloDe(p, m), key: bc.key, p, m, cfg: { base: bc.base, model: m, extra: extraRaciocinio(p, m), ...(p === "kaggle" ? { semFluxo: true } : {}) } } : null;
};

/** `null`: sem cabeçalho. `"invalido"`: fora do formato. Cada voz só recebe a chave do próprio provedor. */
export function conselhoDosCabecalhos(h: Headers): ConselhoServidor | null | "invalido" {
  const bruto = h.get(H_CONSELHO);
  if (bruto === null) return conselhoDoAmbiente();
  if (bruto.length > 5000) return "invalido";
  let j: unknown;
  try {
    j = JSON.parse(bruto);
  } catch {
    return "invalido";
  }
  const p = Corpo.safeParse(j);
  if (!p.success) return "invalido";
  const vistos = new Set<string>();
  const vozes: Voz[] = [];
  let juiz: Voz | undefined;
  for (const [prov, m] of p.data.m) {
    const key = p.data.k[prov];
    if (!key) return "invalido";
    if (vistos.has(`${prov}|${m}`)) continue;
    vistos.add(`${prov}|${m}`);
    const v = voz(prov, m, key);
    if (!v) return "invalido";
    vozes.push(v);
    if (p.data.j && p.data.j[0] === prov && p.data.j[1] === m) juiz = v;
  }
  juiz ??= vozes[0];
  const reservas: Voz[] = [];
  for (const [prov, m] of p.data.r ?? []) {
    const key = p.data.k[prov];
    const v = key && !vistos.has(`${prov}|${m}`) ? voz(prov, m, key) : null;
    if (v) reservas.push(v); // reserva sem chave do provedor é ignorada: ela só existe para ajudar
  }
  return { vozes, juiz, sempre: p.data.s === 1, debate: p.data.d === 1, reservas, rotear: p.data.a === 1 };
}

/** Chaves grátis que o dono do app põe UMA vez nas variáveis de ambiente do servidor (Vercel). Nada vai ao navegador. */
const ENV_CHAVE: Partial<Record<ProvedorId, string>> = { openrouter: "OPENROUTER_API_KEY", nvidia: "NVIDIA_API_KEY", groq: "GROQ_API_KEY", gemini: "GEMINI_API_KEY" };
/** Ordem do juiz: GPT-OSS 120B (Groq) primeiro, depois os grandes da NVIDIA/OpenRouter, depois o Gemini. */
const JUIZ_PREF: Membro[] = [
  { p: "groq", m: "openai/gpt-oss-120b" },
  { p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-ultra-550b-a55b" },
  { p: "gemini", m: "gemini-flash-latest" },
];
const AUX_PREF: Membro[] = [
  { p: "groq", m: "openai/gpt-oss-20b" },
  { p: "openrouter", m: "nvidia/nemotron-3.5-lightning:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-nano-30b-a3b" },
  { p: "gemini", m: "gemini-2.5-flash-lite" },
];

/**
 * O conselho que o servidor monta sozinho com as chaves das variáveis de ambiente: o MAXIMUS já nasce ativo, sem ninguém
 * configurar em Conexões. Devolve `null` se não houver nenhuma chave (aí vale o cérebro local, e isso é dito ao usuário).
 * O juiz é o GPT-OSS 120B quando há chave da Groq; o auxiliar leve atende as perguntas simples.
 */
export function conselhoDoAmbiente(env: Record<string, string | undefined> = process.env): ConselhoServidor | null {
  const chaves: Chaves = {};
  for (const p of Object.keys(ENV_CHAVE) as ProvedorId[]) {
    const v = env[ENV_CHAVE[p] ?? ""]?.trim();
    if (v && chaveRe.test(v)) chaves[p] = v;
  }
  // Padrão (pedido do dono): três modelos de ~1T de famílias diferentes + o resto, com juiz de família distinta (src/lib/trio1t.ts).
  // MAXIMUS_TRIO_1T=0 volta ao conselho antigo.
  const trio = env.MAXIMUS_TRIO_1T !== "0" ? montarTrio1T(chaves) : null;
  const membros = trio ? trio.membros : montarCompleto(chaves);
  const juizM = (trio && trio.juiz) || JUIZ_PREF.find((m) => chaves[m.p]) || membros[0];
  if (!juizM) return null;
  const vozes = membros.map((m) => voz(m.p, m.m, chaves[m.p]!)).filter((v): v is Voz => v !== null);
  let juiz = vozes.find((v) => v.p === juizM.p && v.m === juizM.m);
  if (!juiz) {
    const j = voz(juizM.p, juizM.m, chaves[juizM.p]!);
    if (!j) return null;
    juiz = j;
    vozes.unshift(juiz);
  }
  const auxM = AUX_PREF.find((m) => chaves[m.p]);
  return { vozes, juiz, sempre: env.MAXIMUS_CONSELHO_SEMPRE === "1", debate: env.MAXIMUS_DEBATE === "1", reservas: [], rotear: env.MAXIMUS_ROTEAR !== "0", auxiliar: (auxM && voz(auxM.p, auxM.m, chaves[auxM.p]!)) || undefined, origem: "ambiente" };
}

/** Todos os Nemotron que o Maximus sabe chamar, em ordem de preferência (uma voz por modelo, não por provedor). */
export const NEMOTRONS: Membro[][] = [
  [{ p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" }, { p: "nvidia", m: "nvidia/nemotron-3-ultra-550b-a55b" }],
  [{ p: "openrouter", m: "nvidia/nemotron-3-super-120b-a12b:free" }, { p: "nvidia", m: "nvidia/nemotron-3-super-120b-a12b" }],
];
export const MAX_FULLPOWER = 8;

/**
 * Full Power do servidor: o trio de ~1T + TODOS os Nemotron com chave + o resto do conselho, com debate.
 * Só entra quem tem chave; nada é simulado. Limite de MAX_FULLPOWER vozes para não estourar cota nem tempo.
 */
export function conselhoFullPower(env: Record<string, string | undefined> = process.env): ConselhoServidor | null {
  const base = conselhoDoAmbiente({ ...env, MAXIMUS_TRIO_1T: "1" });
  if (!base) return null;
  const vozes = [...base.vozes];
  const tem = (m: string) => vozes.some((v) => v.m === m);
  for (const alternativas of NEMOTRONS) {
    if (vozes.length >= MAX_FULLPOWER) break;
    if (alternativas.some((a) => tem(a.m))) continue;
    for (const a of alternativas) {
      const k = env[ENV_CHAVE[a.p] ?? ""]?.trim();
      const v = k && chaveRe.test(k) ? voz(a.p, a.m, k) : null;
      if (v) {
        vozes.push(v);
        break;
      }
    }
  }
  return { ...base, vozes, sempre: true, debate: true, rotear: false };
}

/**
 * Roteamento por complexidade: pergunta simples vai ao modelo leve (quando há um), pergunta difícil ao juiz grande
 * (ou ao conselho). Só age no conselho do ambiente; quem configurou o próprio modelo escolhe o que usa.
 */
export function modeloParaPergunta<T extends { key: string; cfg: Cfg }>(base: T, conselho: ConselhoServidor | null, ultima: string): { key: string; cfg: Cfg; leve: boolean } {
  if (conselho?.origem === "ambiente" && conselho.auxiliar && !perguntaDificil(ultima)) return { key: conselho.auxiliar.key, cfg: conselho.auxiliar.cfg, leve: true };
  return { key: base.key, cfg: base.cfg, leve: false };
}

export type CerebroUnico = { key: string; cfg: Cfg; proprio: boolean };
/** O modelo único que atende as ferramentas que não precisam de conselho (Estúdio 3D…): o juiz, o cérebro simples ou a chave do servidor. */
export function cerebroUnico(h: Headers): CerebroUnico | null | "invalido" {
  const c = conselhoDosCabecalhos(h);
  if (c === "invalido") return "invalido";
  if (c) return { key: c.juiz.key, cfg: c.juiz.cfg, proprio: true };
  const u = cerebroDosCabecalhos(h);
  if (u === "invalido") return "invalido";
  if (u) return { key: u.key, cfg: { base: u.base, model: u.model, extra: u.extra }, proprio: true };
  const env = process.env.AI_GATEWAY_API_KEY;
  return env ? { key: env, cfg: llmConfig(), proprio: false } : null;
}

/** Por que uma voz caiu, em duas ou três palavras (vai para o aviso de troca; nunca inclui chave). */
function motivoCurto(e: unknown): string {
  const s = (e as { status?: unknown })?.status;
  if (s === 429) return "limite grátis";
  if (s === 401 || s === 403) return "chave recusada";
  if (s === 404 || s === 400) return "modelo indisponível";
  if (typeof s === "number" && s >= 500) return "provedor fora do ar";
  return "sem resposta a tempo";
}

/** Quantas vozes o roteamento chama numa pergunta difícil. As demais do usuário viram reservas (poupa o limite grátis). */
export const VOZES_POR_TAREFA = 4;

/**
 * Roteamento por tarefa: escolhe, entre as vozes do usuário, as que melhor servem a pergunta (código, contas, texto criativo…).
 * O juiz que o usuário escolheu continua juiz e sempre participa. As vozes que sobram viram reservas do fallback.
 * Sem `rotear`, devolve o conselho como está.
 */
export function rotearConselho(c: ConselhoServidor, ultima: string, aprendido?: unknown): { conselho: ConselhoServidor; tarefa: Tarefa } {
  const tarefa = classificarTarefa(ultima);
  return { conselho: comPerfil(escolherVozes(c, tarefa, aprendido ? somarRegistros(REGISTRO_MEDIDO, lerRegistro(aprendido)) : REGISTRO_MEDIDO), tarefa), tarefa };
}

/** Aplica a amostragem da tarefa (juiz mais frio que as vozes), preservando quem é o juiz e quem é reserva. */
function comPerfil(c: ConselhoServidor, tarefa: Tarefa): ConselhoServidor {
  const perfil = perfilDe(tarefa);
  const novas = new Map<Voz, Voz>();
  const nova = (v: Voz) => {
    let x = novas.get(v);
    if (!x) novas.set(v, (x = { ...v, cfg: comAmostragem(v.cfg, v === c.juiz ? perfil.juiz : perfil.voz) }));
    return x;
  };
  return { ...c, vozes: c.vozes.map(nova), juiz: nova(c.juiz), reservas: c.reservas.map(nova) };
}

function escolherVozes(c: ConselhoServidor, tarefa: Tarefa, registro: Registro): ConselhoServidor {
  if (!c.rotear) return c;
  const ordem = ordenarPorCompetencia(c.vozes.map((v) => ({ m: v.m, v })), tarefa, registro).map((x) => x.v);
  // uma voz por família primeiro: três Nemotron não dão três opiniões
  const vistas = new Set<string>();
  const diversas = ordem.filter((v) => (vistas.has(familia(v.m)) ? false : (vistas.add(familia(v.m)), true)));
  const repetidas = ordem.filter((v) => !diversas.includes(v));
  const escolhidas = [...diversas, ...repetidas].slice(0, VOZES_POR_TAREFA);
  if (!escolhidas.includes(c.juiz)) escolhidas[escolhidas.length - 1 < 0 ? 0 : escolhidas.length - 1] = c.juiz;
  const resto = c.vozes.filter((v) => !escolhidas.includes(v));
  return { ...c, vozes: c.vozes.filter((v) => escolhidas.includes(v)), reservas: [...resto, ...c.reservas].slice(0, 6) };
}

/** Quem escreve a síntese, em ordem: o juiz, depois as vozes que responderam (a melhor para a tarefa primeiro). Se o juiz cair, o próximo assume. */
export function candidatosDeJuiz(c: ConselhoServidor, respostas: Resposta[]): Voz[] {
  const outros = respostas.map((r) => r.voz).filter((v) => v !== c.juiz);
  return [c.juiz, ...outros];
}

/** O conselho só se reúne quando a pergunta pede: conversa curta e simples vai direto ao juiz (poupa o limite grátis). */
const DIFICIL = /\b(por ?que|porque|como|explic|compar|plan[eo]|analis|calcul|decid|estrat|melhor|devo|dilema|prove|demonstr|c[oó]digo|program|resum|escreva|crie|ensine|diferen)/i;
export function perguntaDificil(ultima: string): boolean {
  const t = ultima.trim();
  return t.length >= 80 || (t.length >= 16 && DIFICIL.test(t)); // "como vai?" e afins vão direto ao juiz
}
export const deveReunir = (c: ConselhoServidor, ultima: string) => c.vozes.length > 1 && (c.sempre || perguntaDificil(ultima));

type Msg = { role: "system" | "user" | "assistant"; content: string };
export type Resposta = { rotulo: string; texto: string; juiz: boolean; /** posição da voz no conselho */ idx: number; /** provedor · modelo que escreveu esta resposta */ modelo: string; /** a voz que de fato respondeu (pode ser uma reserva) */ voz: Voz };
export type Troca = { de: string; para: string; motivo: string };

/** Uma voz responde: junta o texto do fluxo (sem o raciocínio), com prazo próprio. Lança em caso de erro ou resposta vazia. */
async function coletar(v: Voz, mensagens: Msg[], signal: AbortSignal, maxTokens: number, prazoMs: number): Promise<string> {
  const ctrl = new AbortController();
  const parar = () => ctrl.abort();
  if (signal.aborted) parar();
  signal.addEventListener("abort", parar, { once: true });
  const t = setTimeout(parar, prazoMs);
  try {
    let texto = "";
    for await (const p of conversarEmFluxo(v.key, mensagens, ctrl.signal, maxTokens, v.cfg)) if (p.k === "d" && texto.length < 3000) texto += p.s;
    texto = texto.trim().slice(0, 3000);
    if (!texto) throw new Error("vazio");
    return texto;
  } finally {
    clearTimeout(t);
    signal.removeEventListener("abort", parar);
  }
}

/**
 * Todas as vozes respondem ao mesmo tempo. Quem falhar ou demorar além do prazo é deixado de fora; o conselho segue com o resto.
 * `aoResponder` é chamado quando cada voz termina (para mostrar no painel "Como pensei").
 */
export async function reunirVozes(c: ConselhoServidor, mensagens: Msg[], signal: AbortSignal, maxTokens: number, aoResponder?: (r: Resposta) => void, prazoMs = 65_000, gracaMs = 10_000, aoTrocar?: (t: Troca) => void): Promise<{ respostas: Resposta[]; erros: unknown[]; trocas: Troca[] }> {
  const trocas: Troca[] = [];
  const reservas = [...c.reservas];
  const respostas: Resposta[] = [];
  const erros: unknown[] = [];
  // Quando metade do conselho (no mínimo 2) já respondeu, quem ainda não respondeu tem só mais `gracaMs`:
  // um modelo travado não segura todos os outros até o prazo final.
  const quorum = Math.min(c.vozes.length, Math.max(2, Math.ceil(c.vozes.length / 2)));
  const grupo = new AbortController();
  const ligar = () => grupo.abort();
  if (signal.aborted) ligar();
  signal.addEventListener("abort", ligar, { once: true });
  let tGraca: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.all(
      c.vozes.map(async (v, idx) => {
        try {
          let quem = v;
          let texto: string;
          try {
            texto = await coletar(v, mensagens, grupo.signal, maxTokens, prazoMs);
          } catch (e) {
            // Fallback explícito: a voz caiu (limite grátis, modelo fora do ar, prazo). Uma reserva ocupa o lugar e a troca é registrada.
            const reserva = grupo.signal.aborted ? undefined : reservas.shift();
            if (!reserva) throw e;
            const t: Troca = { de: nomeReal(v), para: nomeReal(reserva), motivo: motivoCurto(e) };
            trocas.push(t);
            aoTrocar?.(t);
            quem = reserva;
            texto = await coletar(reserva, mensagens, grupo.signal, maxTokens, prazoMs);
          }
          const r: Resposta = { rotulo: quem.rotulo, texto, juiz: v === c.juiz, idx, modelo: nomeReal(quem), voz: quem };
          respostas.push(r);
          aoResponder?.(r);
          if (respostas.length === quorum && respostas.length < c.vozes.length) tGraca = setTimeout(ligar, gracaMs);
        } catch (e) {
          erros.push(e);
        }
      }),
    );
  } finally {
    clearTimeout(tGraca);
    signal.removeEventListener("abort", ligar);
  }
  // o juiz primeiro, os demais na ordem do conselho
  respostas.sort((a, b) => Number(b.juiz) - Number(a.juiz) || a.idx - b.idx);
  return { respostas, erros, trocas };
}

export const DEBATE_PROMPT = `Outros especialistas responderam à mesma pergunta (abaixo). Leia com atenção e REVEJA a sua resposta:
- Se alguém apontou um erro real na sua, corrija. Se o erro for DELE, mantenha a sua e confira de novo.
- Se alguém trouxe algo útil que você não tinha, incorpore.
- Se há desacordo, refaça a conta ou o raciocínio do zero antes de decidir quem está certo; não ceda só para concordar.
Escreva a sua resposta revista completa (não só as mudanças), simples e direta.`;

/**
 * Segunda rodada ("pensar juntos"): cada modelo que respondeu lê as respostas dos outros e revisa a própria.
 * Quem falhar ou demorar nesta rodada mantém a resposta anterior, então o debate nunca piora o que já havia.
 */
export async function debaterVozes(c: ConselhoServidor, base: Msg[], respostas: Resposta[], signal: AbortSignal, maxTokens: number, aoRever?: (r: Resposta) => void, prazoMs = 30_000): Promise<Resposta[]> {
  if (respostas.length < 2) return respostas;
  return Promise.all(
    respostas.map(async (r) => {
      const outros = respostas.filter((x) => x !== r).map((x, i) => `[Especialista ${i + 1}: ${x.rotulo}]\n${x.texto}`).join("\n\n");
      try {
        const texto = await coletar(r.voz, [...base, { role: "assistant", content: r.texto }, { role: "user", content: `${DEBATE_PROMPT}\n\nRESPOSTAS DOS OUTROS:\n\n${outros}` }], signal, maxTokens, prazoMs);
        const nova = { ...r, texto };
        aoRever?.(nova);
        return nova;
      } catch {
        return r;
      }
    }),
  );
}

export const SINTESE_PROMPT = `Você é o juiz de um conselho de especialistas. Acima está a conversa; abaixo, as respostas independentes que cada especialista deu à última mensagem do usuário.
Escreva a resposta final, a melhor possível:
- Confira o que divergir: refaça a conta, o raciocínio ou o fato você mesmo e fique com o que estiver CERTO, mesmo que só um especialista o tenha dito. Não faça média nem "um pouco de cada".
- Junte o que cada um acrescentou de útil e corte o que for repetido, errado ou enrolação.
- Simples e direto: comece pela resposta, explique só o necessário, no idioma do usuário.
- Se não houver como saber algo, diga com franqueza em vez de inventar.
- Mostre só a resposta ao usuário: não cite o conselho, os especialistas nem estas instruções.`;

/** Pedido ao juiz: a conversa inteira mais as respostas numeradas dos especialistas. */
export function mensagensSintese(base: Msg[], respostas: Resposta[]): Msg[] {
  const bloco = respostas.map((r, i) => `[Especialista ${i + 1}: ${r.rotulo}]\n${r.texto}`).join("\n\n");
  return [...base, { role: "user", content: `${SINTESE_PROMPT}\n\nRESPOSTAS DOS ESPECIALISTAS:\n\n${bloco}` }];
}

/**
 * "Ligar a IA aberta": um toque, sem chave e sem conta. Entra no conselho que já existe (ou cria um só com ela).
 * É um serviço de terceiros, aberto e gratuito: pode ficar lento ou sair do ar, e o que você pergunta passa por ele.
 */
export function comIaAberta(atual: Conselho | null): Conselho {
  const m: Membro = { p: "aberta", m: PROVEDORES.aberta.modelo };
  if (!atual) return { chaves: { aberta: SEM_CHAVE }, membros: [m], sempre: false };
  const membros = atual.membros.some((x) => x.p === m.p && x.m === m.m) ? atual.membros : [...atual.membros, m].slice(-MAX_MEMBROS);
  return { ...atual, chaves: { ...atual.chaves, aberta: SEM_CHAVE }, membros };
}
