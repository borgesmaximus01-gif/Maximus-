/** ZIP sem compressão (método "stored"), o bastante para um EPUB: o `mimetype` precisa ir primeiro e sem compactar. Só puro, sem dependências. */

const TABELA = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = TABELA[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

export type ArquivoZip = { nome: string; dados: Uint8Array };

const TEXTO = new TextEncoder();
/** Hora e data do DOS fixas (1/1/2026 00:00), para o mesmo conteúdo dar sempre o mesmo arquivo. */
const DOS_HORA = 0;
const DOS_DATA = ((2026 - 1980) << 9) | (1 << 5) | 1;

export function criarZip(arquivos: readonly ArquivoZip[]): Uint8Array {
  if (arquivos.length > 0xffff) throw new Error("arquivos demais");
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let pos = 0;
  for (const a of arquivos) {
    const nome = TEXTO.encode(a.nome);
    const crc = crc32(a.dados);
    const local = new Uint8Array(30 + nome.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true); // nomes em UTF-8
    lv.setUint16(8, 0, true); // stored
    lv.setUint16(10, DOS_HORA, true);
    lv.setUint16(12, DOS_DATA, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, a.dados.length, true);
    lv.setUint32(22, a.dados.length, true);
    lv.setUint16(26, nome.length, true);
    local.set(nome, 30);
    const cd = new Uint8Array(46 + nome.length);
    const cv = new DataView(cd.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, DOS_HORA, true);
    cv.setUint16(14, DOS_DATA, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, a.dados.length, true);
    cv.setUint32(24, a.dados.length, true);
    cv.setUint16(28, nome.length, true);
    cv.setUint32(42, pos, true);
    cd.set(nome, 46);
    partes.push(local, a.dados);
    central.push(cd);
    pos += local.length + a.dados.length;
  }
  const tamCentral = central.reduce((s, c) => s + c.length, 0);
  const fim = new Uint8Array(22);
  const fv = new DataView(fim.buffer);
  fv.setUint32(0, 0x06054b50, true);
  fv.setUint16(8, arquivos.length, true);
  fv.setUint16(10, arquivos.length, true);
  fv.setUint32(12, tamCentral, true);
  fv.setUint32(16, pos, true);
  const todas = [...partes, ...central, fim];
  const saida = new Uint8Array(todas.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of todas) {
    saida.set(p, o);
    o += p.length;
  }
  return saida;
}

/** Leitura mínima, usada nos testes para conferir o que foi escrito: devolve nome, bytes e se o CRC bate. */
export function lerZip(z: Uint8Array): { nome: string; dados: Uint8Array; crcOk: boolean }[] {
  const v = new DataView(z.buffer, z.byteOffset, z.byteLength);
  const fim = z.length - 22;
  if (fim < 0 || v.getUint32(fim, true) !== 0x06054b50) throw new Error("zip inválido");
  const n = v.getUint16(fim + 10, true);
  let p = v.getUint32(fim + 16, true);
  const out: { nome: string; dados: Uint8Array; crcOk: boolean }[] = [];
  for (let i = 0; i < n; i++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw new Error("zip inválido");
    const crc = v.getUint32(p + 16, true);
    const tam = v.getUint32(p + 24, true);
    const nl = v.getUint16(p + 28, true);
    const off = v.getUint32(p + 42, true);
    const nome = new TextDecoder().decode(z.subarray(p + 46, p + 46 + nl));
    const nlLocal = v.getUint16(off + 26, true);
    const el = v.getUint16(off + 28, true);
    const ini = off + 30 + nlLocal + el;
    const dados = z.subarray(ini, ini + tam);
    out.push({ nome, dados, crcOk: crc32(dados) === crc });
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
