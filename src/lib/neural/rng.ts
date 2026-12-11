/** Gerador pseudoaleatório com semente (mulberry32): o treino é reprodutível e testável. */
export function criarRng(semente: number) {
  let a = semente >>> 0;
  const proximo = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  /** Distribuição normal padrão (Box-Muller). */
  const normal = () => {
    const u = Math.max(proximo(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * proximo());
  };
  const inteiro = (n: number) => Math.floor(proximo() * n);
  return { proximo, normal, inteiro };
}
export type Rng = ReturnType<typeof criarRng>;

/** Embaralha uma cópia (Fisher-Yates). */
export function embaralhar<T>(xs: readonly T[], rng: Rng): T[] {
  const a = xs.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rng.inteiro(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Cede o controle ao navegador para a tela não travar durante o treino. */
export const respirar = () => new Promise<void>((r) => setTimeout(r, 0));
