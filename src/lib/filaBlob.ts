import { get, put } from "@vercel/blob";
import { Documento, documentoVazio, type Armazem } from "./filaServidor";

const CAMINHO = "fila/ordens.json";

/** Armazém da fila no Vercel Blob privado. A leitura valida o formato; documento ilegível é tratado como erro, nunca apagado. */
export class ArmazemBlob implements Armazem {
  async ler(): Promise<Documento> {
    const r = await get(CAMINHO, { access: "private", useCache: false });
    if (!r || r.statusCode !== 200) return documentoVazio();
    const p = Documento.safeParse(JSON.parse(await new Response(r.stream).text()));
    if (!p.success) throw new Error("Documento da fila fora do formato.");
    return p.data;
  }
  async gravar(doc: Documento, esperada: number): Promise<boolean> {
    // checagem otimista: relê a versão logo antes de gravar (não há transação no Blob; ver nota em filaServidor.ts)
    const atual = await this.ler();
    if (atual.versao !== esperada) return false;
    await put(CAMINHO, JSON.stringify(doc), { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "application/json", cacheControlMaxAge: 0 });
    return true;
  }
}
