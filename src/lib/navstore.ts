/** Navegação persistente: último destino e recentes, só neste navegador. */
const KEY = "maximus.nav.v1";
export type NavSalva = { ultimo: string | null; recentes: string[] };
export const NAV_VAZIA: NavSalva = { ultimo: null, recentes: [] };

export function registrarRecente(lista: string[], id: string, max = 6): string[] {
  return [id, ...lista.filter((x) => x !== id)].slice(0, max);
}

export function lerNav(): NavSalva {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "null");
    if (!raw || typeof raw !== "object") return NAV_VAZIA;
    const ok = (x: unknown): x is string => typeof x === "string" && x.length < 80;
    return { ultimo: ok(raw.ultimo) ? raw.ultimo : null, recentes: Array.isArray(raw.recentes) ? raw.recentes.filter(ok).slice(0, 6) : [] };
  } catch {
    return NAV_VAZIA;
  }
}

export function gravarNav(n: NavSalva) {
  try {
    localStorage.setItem(KEY, JSON.stringify(n));
  } catch {
    /* armazenamento cheio ou bloqueado: a navegação segue sem persistir */
  }
}

const KEY_PAINEL = "maximus.painel.v1";
export const PAINEL_MIN = 340;
export const limitarPainel = (px: number, largura: number) => Math.round(Math.min(Math.max(px, PAINEL_MIN), Math.max(PAINEL_MIN, Math.min(900, largura * 0.62))));
export function lerPainel(): number | null {
  try {
    const n = Number(localStorage.getItem(KEY_PAINEL));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}
export function gravarPainel(px: number) {
  try {
    localStorage.setItem(KEY_PAINEL, String(px));
  } catch {
    /* sem persistência */
  }
}
