/**
 * Leitor mínimo de ZIP (só leitura, sem dependências) para DOCX e EPUB. Usa a DecompressionStream do navegador/Node.
 * Defesas: limite de entradas, de tamanho por entrada e total descompactado (bomba de compressão), só método 0 (guardado)
 * e 8 (deflate), nada é gravado em disco e caminhos nunca são usados como arquivo.
 */
export const ZIP_LIMITES = { entradas: 2000, porEntrada: 8 * 1024 * 1024, total: 40 * 1024 * 1024 } as const;
export type EntradaZip = { nome: string; metodo: number; tamComp: number; tamReal: number; deslocamento: number };

const u16 = (d: DataView, o: number) => d.getUint16(o, true);
const u32 = (d: DataView, o: number) => d.getUint32(o, true);

export function listarZip(buf: ArrayBuffer): EntradaZip[] {
  const d = new DataView(buf);
  let fim = -1;
  for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 22 - 65535); i--) if (u32(d, i) === 0x06054b50) { fim = i; break; }
  if (fim < 0) throw new Error("Arquivo ZIP inválido.");
  const n = u16(d, fim + 10);
  let o = u32(d, fim + 16);
  if (n > ZIP_LIMITES.entradas) throw new Error("ZIP com entradas demais.");
  const out: EntradaZip[] = [];
  for (let i = 0; i < n; i++) {
    if (o + 46 > buf.byteLength || u32(d, o) !== 0x02014b50) throw new Error("ZIP corrompido.");
    const nl = u16(d, o + 28), el = u16(d, o + 30), cl = u16(d, o + 32);
    const nome = new TextDecoder().decode(new Uint8Array(buf, o + 46, nl));
    out.push({ nome, metodo: u16(d, o + 10), tamComp: u32(d, o + 20), tamReal: u32(d, o + 24), deslocamento: u32(d, o + 42) });
    o += 46 + nl + el + cl;
  }
  return out;
}

export async function lerEntrada(buf: ArrayBuffer, e: EntradaZip, orcamento: { restante: number }): Promise<Uint8Array> {
  if (e.tamReal > ZIP_LIMITES.porEntrada || e.tamReal > orcamento.restante) throw new Error("Arquivo descompactado grande demais.");
  const d = new DataView(buf);
  const o = e.deslocamento;
  if (o + 30 > buf.byteLength || u32(d, o) !== 0x04034b50) throw new Error("ZIP corrompido.");
  const ini = o + 30 + u16(d, o + 26) + u16(d, o + 28);
  if (ini + e.tamComp > buf.byteLength) throw new Error("ZIP corrompido.");
  const bruto = new Uint8Array(buf, ini, e.tamComp);
  orcamento.restante -= e.tamReal;
  if (e.metodo === 0) return bruto.slice();
  if (e.metodo !== 8) throw new Error("Método de compressão não suportado.");
  const leitor = new Blob([bruto]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const partes: Uint8Array[] = [];
  let tam = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    tam += value.length;
    if (tam > e.tamReal || tam > ZIP_LIMITES.porEntrada) { await leitor.cancel(); throw new Error("Arquivo descompactado maior que o declarado."); }
    partes.push(value);
  }
  const r = new Uint8Array(tam);
  let p = 0;
  for (const x of partes) { r.set(x, p); p += x.length; }
  return r;
}
