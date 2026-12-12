/**
 * Texturas abertas (CC0) para o Estúdio 3D, com queda segura para o material atual.
 * Fonte: Poly Haven (https://polyhaven.com, CC0). Só mapa de cor 1K em JPG, carregado sob demanda; liga sozinho (NEXT_PUBLIC_TEXTURAS_ABERTAS=0 desliga e tira dl.polyhaven.org do `img-src`/`connect-src` da CSP, em src/proxy.ts). Falhou uma vez? Fica desligada na sessão.
 * NÃO verificado num aparelho real: os nomes de ativos e o CORS do servidor não puderam ser testados daqui (rede bloqueada).
 */
export type AcabamentoId = "liso" | "madeira" | "pedra" | "metal";
export type Acabamento = { id: AcabamentoId; rotulo: string; ativo?: string; licenca?: string };

export const ACABAMENTOS: readonly Acabamento[] = [
  { id: "liso", rotulo: "Liso (padrão)" },
  { id: "madeira", rotulo: "Madeira", ativo: "wood_planks_grey", licenca: "CC0 · Poly Haven" },
  { id: "pedra", rotulo: "Pedra", ativo: "rock_boulder_dry", licenca: "CC0 · Poly Haven" },
  { id: "metal", rotulo: "Metal escovado", ativo: "metal_plate", licenca: "CC0 · Poly Haven" },
] as const;

const ID_ATIVO = /^[a-z0-9_]{3,60}$/;
export const HOST_TEXTURAS = "https://dl.polyhaven.org";

export const acabamentoDe = (id: string): Acabamento => ACABAMENTOS.find((a) => a.id === id) ?? ACABAMENTOS[0];

/** URL do mapa de cor 1K, ou null se o nome do ativo não for seguro. */
export function urlDaTextura(ativo: string): string | null {
  return ID_ATIVO.test(ativo) ? `${HOST_TEXTURAS}/file/ph-assets/Textures/jpg/1k/${ativo}/${ativo}_diff_1k.jpg` : null;
}

export type DepsTextura = {
  ligada: () => boolean;
  /** Baixa a imagem e a devolve pronta para virar textura (ou lança). */
  baixar: (url: string, sinal: AbortSignal) => Promise<ImageBitmap>;
  tempoMs?: number;
};

let desligada = false;
const cache = new Map<string, Promise<ImageBitmap | null>>();
/** Só para os testes. */
export const _reiniciarTexturas = () => {
  desligada = false;
  cache.clear();
};

const padrao: DepsTextura = {
  ligada: () => process.env.NEXT_PUBLIC_TEXTURAS_ABERTAS !== "0" && typeof window !== "undefined",
  baixar: async (url, sinal) => {
    const r = await fetch(url, { signal: sinal, mode: "cors", credentials: "omit", referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error(String(r.status));
    const b = await r.blob();
    if (b.size > 6 * 1024 * 1024 || !/^image\/(jpeg|png)$/.test(b.type)) throw new Error("tipo ou tamanho");
    return createImageBitmap(b);
  },
};

/** Carrega a textura do acabamento; `null` = use o material atual (liso, desligado, falha ou tempo esgotado). */
export function carregarAcabamento(id: AcabamentoId, deps: DepsTextura = padrao): Promise<ImageBitmap | null> {
  const a = acabamentoDe(id);
  const url = a.ativo ? urlDaTextura(a.ativo) : null;
  if (!url || desligada || !deps.ligada()) return Promise.resolve(null);
  const antes = cache.get(url);
  if (antes) return antes;
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), deps.tempoMs ?? 20_000);
  const p = deps
    .baixar(url, ctrl.signal)
    .catch(() => {
      desligada = true;
      cache.delete(url);
      return null;
    })
    .finally(() => clearTimeout(t));
  cache.set(url, p);
  return p;
}
