/**
 * O que a sala de aula 3D mostra no momento. A aula (painel) publica aqui; a cena 3D só lê.
 * Um pequeno repositório fora do React: o painel e a cena ficam em árvores diferentes.
 */
export type Palco = {
  ativo: boolean;
  titulo: string;
  linhas: string[];
  /** etapas de um processo, desenhadas como caixas com setas no pé do quadro */
  esquema: string[];
  /** o professor está falando agora */
  falando: boolean;
  passo: number;
  total: number;
};

export const PALCO_VAZIO: Palco = { ativo: false, titulo: "Qual aula vamos dar hoje?", linhas: ["Digite um tema no painel ao lado.", "Pode ser qualquer assunto."], esquema: [], falando: false, passo: 0, total: 0 };

let atual: Palco = PALCO_VAZIO;
const ouvintes = new Set<() => void>();

export const lerPalco = () => atual;
export function definirPalco(p: Partial<Palco>) {
  atual = { ...atual, ...p };
  ouvintes.forEach((f) => f());
}
export const limparPalco = () => {
  atual = PALCO_VAZIO;
  ouvintes.forEach((f) => f());
};
export function assinarPalco(f: () => void) {
  ouvintes.add(f);
  return () => {
    ouvintes.delete(f);
  };
}

/** Quebra o texto em linhas que cabem em `larg` pixels, medindo com a função dada. */
export function quebrarLinhas(texto: string, larg: number, medir: (s: string) => number): string[] {
  const out: string[] = [];
  let linha = "";
  for (const w of texto.split(/\s+/).filter(Boolean)) {
    const tent = linha ? `${linha} ${w}` : w;
    if (linha && medir(tent) > larg) {
      out.push(linha);
      linha = w;
    } else linha = tent;
  }
  if (linha) out.push(linha);
  return out;
}
