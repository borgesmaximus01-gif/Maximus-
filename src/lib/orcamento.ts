/**
 * Orçamento central do servidor (Estatuto §6 e §59, achado S-03): teto por provedor, por dia e por minuto, contado em cada chamada REAL de modelo
 * que usa a chave do servidor. Ao estourar, a chamada é recusada com 429 (o conselho já trata como "limite grátis" e passa para outra voz).
 *
 * Limites padrão conservadores para planos grátis (mudam toda semana: ajuste por `MAXIMUS_ORCAMENTO_<PROVEDOR>=dia/minuto`, p. ex. `MAXIMUS_ORCAMENTO_NVIDIA=150/20`).
 * O provedor "gateway" (Vercel AI Gateway) é PAGO: padrão 0, só liga com `MAXIMUS_ORCAMENTO_GATEWAY=dia/minuto` explícito (custo adicional R$ 0,00).
 * Chaves que o dono digita no navegador (cabeçalhos) não gastam o orçamento do servidor e nunca são limitadas aqui.
 *
 * Limite honesto: os contadores vivem na memória de cada instância serverless; ficam por instância e zeram quando ela é reciclada. Reduzem o abuso e
 * o gasto, mas não são um total global exato; um armazém durável fica no backlog (B-05).
 */
export type Limite = { dia: number; minuto: number };

export const LIMITES_PADRAO: Record<string, Limite> = {
  nvidia: { dia: 120, minuto: 15 },
  groq: { dia: 200, minuto: 20 },
  openrouter: { dia: 50, minuto: 8 },
  gemini: { dia: 200, minuto: 12 },
  cloudflare: { dia: 100, minuto: 10 },
  mistral: { dia: 100, minuto: 10 },
  gateway: { dia: 0, minuto: 0 },
};

const HOSTS: [RegExp, string][] = [
  [/(^|\.)nvidia\.com$/, "nvidia"],
  [/(^|\.)groq\.com$/, "groq"],
  [/(^|\.)openrouter\.ai$/, "openrouter"],
  [/(^|\.)googleapis\.com$/, "gemini"],
  [/(^|\.)cloudflare\.com$/, "cloudflare"],
  [/(^|\.)mistral\.ai$/, "mistral"],
  [/(^|\.)vercel\.sh$/, "gateway"],
];

/** Provedor de um endereço base; `null` para endereços do próprio usuário (nó Kaggle, servidor local…). */
export function provedorDaBase(base: string): string | null {
  try {
    const h = new URL(base).hostname;
    return HOSTS.find(([re]) => re.test(h))?.[1] ?? null;
  } catch {
    return null;
  }
}

export function limiteDe(prov: string, env: Record<string, string | undefined> = process.env): Limite {
  const bruto = env[`MAXIMUS_ORCAMENTO_${prov.toUpperCase()}`];
  const m = bruto?.match(/^(\d{1,6})\/(\d{1,4})$/);
  if (m) return { dia: Number(m[1]), minuto: Number(m[2]) };
  return LIMITES_PADRAO[prov] ?? { dia: 100, minuto: 10 };
}

/** O dia do orçamento vira à meia-noite de Brasília (UTC−3, sem horário de verão desde 2019). */
export const diaDe = (ms: number) => new Date(ms - 3 * 3600_000).toISOString().slice(0, 10);

type Contador = { dia: string; usadoDia: number; janela: number[]; recusadas: number };
const contadores = new Map<string, Contador>();

export type Decisao = { ok: true } | { ok: false; motivo: "dia" | "minuto" };

/** Pede uma chamada: se couber, conta e devolve ok; senão recusa sem contar. */
export function tentar(prov: string, agora = Date.now(), env: Record<string, string | undefined> = process.env): Decisao {
  const lim = limiteDe(prov, env);
  const hoje = diaDe(agora);
  let c = contadores.get(prov);
  if (!c || c.dia !== hoje) contadores.set(prov, (c = { dia: hoje, usadoDia: 0, janela: [], recusadas: c?.recusadas ?? 0 }));
  c.janela = c.janela.filter((t) => t > agora - 60_000);
  if (c.usadoDia >= lim.dia) return (c.recusadas++, { ok: false, motivo: "dia" });
  if (c.janela.length >= lim.minuto) return (c.recusadas++, { ok: false, motivo: "minuto" });
  c.usadoDia++;
  c.janela.push(agora);
  return { ok: true };
}

export type LinhaPainel = { provedor: string; usadoHoje: number; limiteDia: number; usadoUltimoMinuto: number; limiteMinuto: number; recusadas: number };
export function painel(agora = Date.now(), env: Record<string, string | undefined> = process.env): { dia: string; escopo: string; provedores: LinhaPainel[] } {
  const hoje = diaDe(agora);
  const nomes = new Set([...Object.keys(LIMITES_PADRAO), ...contadores.keys()]);
  const provedores = [...nomes].sort().map((provedor) => {
    const c = contadores.get(provedor);
    const lim = limiteDe(provedor, env);
    const vivo = c && c.dia === hoje;
    return { provedor, usadoHoje: vivo ? c.usadoDia : 0, limiteDia: lim.dia, usadoUltimoMinuto: c ? c.janela.filter((t) => t > agora - 60_000).length : 0, limiteMinuto: lim.minuto, recusadas: c?.recusadas ?? 0 };
  });
  return { dia: hoje, escopo: "memória desta instância do servidor (não é total global)", provedores };
}

export const _zerarParaTeste = () => contadores.clear();

/** A chave é uma das que o servidor guarda no ambiente? Só essas gastam o orçamento do dono. */
export function ehChaveDoServidor(key: string, env: Record<string, string | undefined> = process.env): boolean {
  if (!key || key.length < 8) return false;
  // Cloudflare guarda "ID_DA_CONTA:TOKEN" no ambiente e usa só o token na chamada.
  return Object.values(env).some((v) => typeof v === "string" && v.length >= 8 && (v === key || v.endsWith(`:${key}`)));
}
