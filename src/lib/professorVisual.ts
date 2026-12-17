/** Aparência e animação do professor 3D: funções puras (testáveis sem WebGL). */

export type Aparencia = { pele: string; cabelo: string; paleto: string; camisa: string; gravata: string; olhos: string; cabeloTipo: "curto" | "medio" | "longo"; barba: boolean; oculos: boolean };

const PELES = ["#f1c9a5", "#e0ac86", "#c68863", "#a46a45", "#7b4a30"];
const CABELOS = ["#1c1410", "#3b2616", "#6b4a2b", "#a8a29a", "#d8c9a3"];
const PALETOS = ["#1d2733", "#2b2b2f", "#3a2f2a", "#1f3a36", "#33263f"];
const CAMISAS = ["#f4f1ea", "#dfe6ee", "#efe6d5"];
const GRAVATAS = ["#9a7b2f", "#7a1f2b", "#27415c", "#3d3d3d"];
const OLHOS = ["#3b2a1d", "#4b6a7a", "#3c5a3c", "#222222"];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T,>(a: T[], h: number, salt: number): T => a[Math.floor(((Math.imul(h ^ salt, 2654435761) >>> 0) / 4294967296) * a.length)];

/** O mesmo professor (id) tem sempre a mesma aparência; professores diferentes parecem pessoas diferentes. */
export function aparencia(id: string): Aparencia {
  const h = hash(id);
  return {
    pele: pick(PELES, h, 1), cabelo: pick(CABELOS, h, 2), paleto: pick(PALETOS, h, 3), camisa: pick(CAMISAS, h, 4), gravata: pick(GRAVATAS, h, 5), olhos: pick(OLHOS, h, 6),
    cabeloTipo: pick(["curto", "medio", "longo"] as const, h, 7), barba: (h >> 5) % 3 === 0, oculos: (h >> 9) % 3 === 0,
  };
}

/** Abertura da boca (0 a 1): ritmo de sílabas quando fala, fechada quando não. Sem áudio, é só movimento, não leitura labial. */
export function aberturaBoca(t: number, falando: boolean): number {
  if (!falando) return 0;
  const s = Math.abs(Math.sin(t * 9.1)) * 0.6 + Math.abs(Math.sin(t * 5.3 + 1.2)) * 0.4;
  return Math.min(1, Math.max(0.08, s));
}

/** Abertura das pálpebras (1 aberto, 0 fechado): pisca a cada ~3,6 s, durante 0,16 s. `fase` desloca o ritmo. */
export function abertura(t: number, fase = 0): number {
  const ciclo = 3.6, dur = 0.16;
  const x = ((t + fase) % ciclo + ciclo) % ciclo;
  if (x > dur) return 1;
  const m = x / dur; // 0..1
  return Math.abs(m * 2 - 1);
}

/** Respiração: elevação suave do tronco, em unidades da cena. */
export const respiracao = (t: number): number => Math.sin(t * 1.6) * 0.012;

/** Gira a cabeça na direção do ponteiro, limitada para nunca torcer o pescoço. */
export function olhar(px: number, py: number): { yaw: number; pitch: number } {
  const c = (v: number) => Math.max(-1, Math.min(1, v));
  return { yaw: c(px) * 0.35, pitch: -c(py) * 0.2 };
}
