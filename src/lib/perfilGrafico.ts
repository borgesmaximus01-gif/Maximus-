/**
 * Perfis gráficos do 3D: econômico, equilibrado, alto e cinematográfico. O padrão é sugerido pelo aparelho
 * (memória, núcleos, redução de movimento, largura) e o dono pode trocar; a escolha fica neste aparelho.
 * Os números são parâmetros de custo (resolução interna, pós-processamento, partículas), não medidas de FPS:
 * FPS real depende da GPU do aparelho e precisa ser medido nele.
 */
export type PerfilId = "economico" | "equilibrado" | "alto" | "cinematografico";
export type ParamsGraficos = { rotulo: string; pixDpr: number; dprMax: number; bloom: boolean; msaa: number; particulas: number; autoRotacao: boolean };

export const PERFIS: Record<PerfilId, ParamsGraficos> = {
  economico: { rotulo: "Econômico", pixDpr: 0.2, dprMax: 1, bloom: false, msaa: 0, particulas: 0, autoRotacao: false },
  equilibrado: { rotulo: "Equilibrado", pixDpr: 0.3, dprMax: 1.5, bloom: true, msaa: 0, particulas: 24, autoRotacao: true },
  alto: { rotulo: "Alta qualidade", pixDpr: 0.45, dprMax: 2, bloom: true, msaa: 4, particulas: 36, autoRotacao: true },
  cinematografico: { rotulo: "Cinematográfico", pixDpr: 0.6, dprMax: 2, bloom: true, msaa: 8, particulas: 64, autoRotacao: true },
};
export const PERFIS_IDS = Object.keys(PERFIS) as PerfilId[];
export const ehPerfil = (x: unknown): x is PerfilId => typeof x === "string" && Object.hasOwn(PERFIS, x);

export type Aparelho = { memoriaGb?: number; nucleos?: number; reduzirMovimento?: boolean; largura?: number };

/** Sugestão conservadora: na dúvida, equilibrado; aparelho modesto ou movimento reduzido, econômico. Nunca sugere o cinematográfico sozinho. */
export function sugerir(a: Aparelho): PerfilId {
  if (a.reduzirMovimento) return "economico";
  if ((a.memoriaGb !== undefined && a.memoriaGb <= 2) || (a.nucleos !== undefined && a.nucleos <= 2)) return "economico";
  if ((a.largura ?? 1024) < 700) return (a.memoriaGb ?? 4) >= 8 && (a.nucleos ?? 4) >= 8 ? "equilibrado" : "economico";
  if ((a.memoriaGb ?? 0) >= 8 && (a.nucleos ?? 0) >= 8) return "alto";
  return "equilibrado";
}

const CHAVE = "maximus.perfilgrafico.v1";
export function lerPerfil(a: Aparelho): PerfilId {
  try {
    const v = localStorage.getItem(CHAVE);
    if (ehPerfil(v)) return v;
  } catch {
    /* sem armazenamento: usa a sugestão */
  }
  return sugerir(a);
}
export function salvarPerfil(p: PerfilId) {
  try {
    localStorage.setItem(CHAVE, p);
  } catch {
    /* ignora */
  }
}
export const aparelhoAtual = (): Aparelho =>
  typeof window === "undefined"
    ? {}
    : {
        memoriaGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory,
        nucleos: navigator.hardwareConcurrency,
        reduzirMovimento: window.matchMedia?.("(prefers-reduced-motion: reduce)").matches,
        largura: window.innerWidth,
      };
