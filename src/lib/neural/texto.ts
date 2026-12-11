/** Texto → números. Tudo aqui é puro (sem DOM), para rodar no navegador e nos testes. */
export const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

const STOP_TXT =
  "nao sim vez coisa coisas forma parte pode podem deve devem usar use uso ser ter fazer ficar ficam deixar a o as os um uma uns umas de do da dos das em no na nos nas por para pra com sem sob sobre entre ate ao aos que se e ou mas nem como quando onde porque pois ja mais menos muito muita muitos muitas pouco tambem so ainda entao isso isto esse essa esses essas este esta estes estas aquele aquela aquilo ele ela eles elas eu tu voce voces nos vos me te lhe lhes meu minha meus minhas seu sua seus suas nosso nossa teu tua ser sou es e somos sao era foi sera estar esta estou estao estava tem ter tenho temos tinha ha haver vai vou vamos fazer faz fiz posso pode podem quero quer qual quais quem cada outro outra outros outras mesmo mesma todo toda todos todas depois antes agora aqui ali la assim bem mal tao tanto sempre nunca the of and to in is it that for on as with was at by an be this are from or have not but they his her which you one all were we when there can more has had will would their what so if about out up them then she other into than its who only do no my your any these those been also how some very just over such our may most like through each between after before because while where being under both during again here too does did could should might must us him me i am s t ll re ve d".split(
    " ",
  );
export const STOP = new Set(STOP_TXT);

/** Palavras (sem acento, minúsculas). `semStop` tira artigos, preposições etc. */
export function palavras(texto: string, semStop = false): string[] {
  const out = norm(texto).match(/[a-z0-9]+/g) ?? [];
  return out.filter((w) => w.length >= 2 && !(semStop && STOP.has(w)));
}

/** Hash FNV-1a de 32 bits. */
export function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export type Esparso = { idx: number[]; val: number[] };

/**
 * Vetor esparso por "hashing trick": palavras, pares de palavras e trigramas de letras (aguenta erro de digitação),
 * normalizado em L2. É a entrada da rede roteadora.
 */
export function caracteristicas(texto: string, baldes = 2048): Esparso {
  const ws = palavras(texto);
  const cont = new Map<number, number>();
  const somar = (chave: string, peso: number) => {
    const i = fnv1a(chave) % baldes;
    cont.set(i, (cont.get(i) ?? 0) + peso);
  };
  for (let i = 0; i < ws.length; i++) {
    const w = ws[i];
    if (!STOP.has(w)) somar(`u:${w}`, 1);
    if (i + 1 < ws.length) somar(`b:${w}_${ws[i + 1]}`, 0.6);
    if (w.length >= 4 && !STOP.has(w)) {
      const p = `<${w}>`;
      for (let k = 0; k + 3 <= p.length; k++) somar(`c:${p.slice(k, k + 3)}`, 0.25);
    }
  }
  let n2 = 0;
  for (const v of cont.values()) n2 += v * v;
  const n = Math.sqrt(n2) || 1;
  const idx: number[] = [];
  const val: number[] = [];
  for (const [i, v] of cont) {
    idx.push(i);
    val.push(v / n);
  }
  return { idx, val };
}
