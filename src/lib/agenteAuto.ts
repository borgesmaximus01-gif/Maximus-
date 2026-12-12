import { AGENTS } from "./agents";
import { MODO_DO_AGENTE } from "./ordens";
import type { ModeId } from "./security";

/**
 * Os agentes trabalham nos bastidores: a cada mensagem, o MAXIMUS escolhe sozinho o especialista que mais combina
 * com o pedido (palavras da missão e da área + o assunto do modo) e usa o método dele no prompt. Você não precisa escolher.
 */
const PARADAS = new Set("para com sem uma uns umas dos das nos nas por que como mais mas isso esse essa este esta meu minha meus minhas seu sua você voce quero preciso fazer faça faca pode ajuda ajude sobre entre ser ter está estou foi são sao quando onde qual quais muito pouco todo toda cada também tambem ainda já aqui ali".split(" "));

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const radical = (w: string) => (w.length > 6 ? w.slice(0, 6) : w.length > 4 ? w.slice(0, 5) : w);
const termos = (s: string) => [...new Set(norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 4 && !PARADAS.has(w)).map(radical))];

const PERFIL = Object.entries(AGENTS).map(([id, a]) => ({ id, t: new Set(termos(`${a.area} ${a.mission}`)) }));

/** Pontua cada agente: termos em comum com o pedido; o modo do assunto desempata a favor do agente daquele modo. */
export function rankearAgentes(texto: string, modo: ModeId): { id: string; pontos: number }[] {
  const q = termos(texto);
  return PERFIL.map(({ id, t }) => {
    let p = 0;
    for (const w of q) if (t.has(w)) p += 2;
    if (MODO_DO_AGENTE[id] === modo && id !== "max") p += 1;
    return { id, pontos: p };
  }).sort((a, b) => b.pontos - a.pontos);
}

/** O agente escolhido pelo MAXIMUS; `explicito` (comando de voz "especialista X") sempre vale. Sem sinal claro, fica o Max. */
export function escolherAgente(texto: string, modo: ModeId, explicito?: string): string {
  if (explicito && explicito !== "max" && Object.hasOwn(AGENTS, explicito)) return explicito;
  const [a, b] = rankearAgentes(texto, modo);
  if (!a || a.pontos < 4 || (b && a.pontos - b.pontos < 2 && a.pontos < 6)) return "max";
  return a.id;
}
