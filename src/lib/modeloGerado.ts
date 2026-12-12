/** Último modelo GLB gerado a partir de imagem (nó Kaggle), guardado só na memória da aba para o palco do Estúdio mostrar. */
let atual: ArrayBuffer | null = null;
const ouvintes = new Set<() => void>();
export const modeloGerado = () => atual;
export function definirModeloGerado(b: ArrayBuffer | null) {
  atual = b;
  ouvintes.forEach((f) => f());
}
export function assinarModeloGerado(f: () => void) {
  ouvintes.add(f);
  return () => void ouvintes.delete(f);
}
