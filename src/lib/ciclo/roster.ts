import { AGENTS } from "../agents";
import { AUXILIARES } from "../auxiliares";

/**
 * Os 53 agentes: Max + 26 especialistas nomeados (src/lib/agents.ts) + 26 auxiliares.
 * Auxiliares 01–05: Apogeu; 06–10: Royal; 11–15: Courage; 16–20: Spartacus; 21–25: Colosso; 26: Prime.
 */
export type Modelo = { p: "openrouter" | "nvidia" | "groq" | "gemini"; m: string };
export type Papel = { id: string; nome: string; area: string; missao: string; auxiliar: boolean; superior?: string };

export const PAPEIS: Papel[] = [
  ...Object.entries(AGENTS).map(([id, a]) => ({ id, nome: a.name, area: a.area, missao: a.mission, auxiliar: false })),
  ...AUXILIARES.map((a) => ({ id: a.id, nome: a.nome, area: a.area, missao: a.missao, auxiliar: true, superior: a.superior })),
];
export const PAPEL = Object.fromEntries(PAPEIS.map((p) => [p.id, p])) as Record<string, Papel>;
export const existe = (id: string) => Object.hasOwn(PAPEL, id);

/**
 * Modelos GRÁTIS conhecidos (custo R$ 0,00). Os pagos do catálogo (Kimi K3, DeepSeek V4 Pro, K2 Thinking no OpenRouter) ficam de fora.
 * Modelos de classes diferentes, para que agentes diferentes realmente pensem com modelos diferentes.
 */
export const MODELOS_GRATIS: Modelo[] = [
  { p: "openrouter", m: "nvidia/nemotron-3-ultra-550b-a55b:free" },
  { p: "groq", m: "openai/gpt-oss-120b" },
  { p: "openrouter", m: "inclusionai/ling-2.6-1t:free" },
  { p: "gemini", m: "gemini-flash-latest" },
  { p: "openrouter", m: "moonshotai/kimi-k2:free" },
  { p: "nvidia", m: "nvidia/nemotron-3-super-120b-a12b" },
  { p: "openrouter", m: "nvidia/nemotron-3-super-120b-a12b:free" },
  { p: "groq", m: "openai/gpt-oss-20b" },
  { p: "openrouter", m: "nvidia/nemotron-3.5-lightning:free" },
];
const PESADOS = new Set(["max", "invictus", "honor", "sentinela", "magno", "vulcanus", "maestro", "yasaf", "knight"]);

const h = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Cadeia de modelos de um agente: o principal (fixo por agente, para o seu "jeito de pensar" ser estável) e as reservas.
 * Pesados começam nos maiores; os demais se espalham pela lista; auxiliares ficam nos leves, com os grandes de reserva.
 */
export function cadeiaDoAgente(id: string): Modelo[] {
  const pool = PESADOS.has(id) ? MODELOS_GRATIS.slice(0, 5) : PAPEL[id]?.auxiliar ? MODELOS_GRATIS.slice(5) : MODELOS_GRATIS;
  const ini = h(id) % pool.length;
  const principal = pool[ini];
  const resto = MODELOS_GRATIS.filter((x) => x !== principal);
  return [principal, ...resto];
}
