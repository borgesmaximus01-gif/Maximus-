import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import http from "node:http";
import https from "node:https";
import type { IncomingMessage } from "node:http";
import { extrairHtml, limpar, type Extraido } from "./extrair";
import { ipPublico, validarUrl } from "./rede";

/**
 * Leitor de páginas da web para o servidor. A segurança vem de quatro camadas:
 *  1. a URL passa por `validarUrl` (http/https, portas 80/443, sem usuário/senha, sem nome interno, sem IP privado);
 *  2. a resolução de nomes é feita AQUI e o endereço validado é o mesmo usado para conectar (sem janela para
 *     "DNS rebinding": não há uma segunda consulta entre verificar e conectar);
 *  3. cada redirecionamento recomeça pela camada 1;
 *  4. tipo, tamanho e tempo da resposta têm teto, e o corpo é tratado só como texto.
 */
export type OpcoesLeitor = {
  maxBytes?: number;
  tempoMs?: number;
  saltos?: number;
  /** só para testes: troca a resolução de nomes */
  resolver?: (host: string) => Promise<{ address: string; family: 4 | 6 }[]>;
  /** só para testes: permite conectar em endereços não públicos (nunca é passado pelas rotas) */
  permitirPrivado?: boolean;
  /** só para testes: portas extras permitidas (nunca é passado pelas rotas) */
  portasExtras?: number[];
};

export class ErroLeitor extends Error {
  constructor(
    msg: string,
    readonly status = 502,
  ) {
    super(msg);
  }
}

export type Pagina = { url: string; titulo: string; texto: string; links: { url: string; texto: string }[]; bytes: number };

const TIPOS_OK = /^(text\/html|application\/xhtml\+xml|text\/plain|text\/markdown)\b/i;

function resolverPadrao(host: string): Promise<{ address: string; family: 4 | 6 }[]> {
  return new Promise((res, rej) =>
    dnsLookup(host, { all: true, verbatim: true }, (e, a: LookupAddress[]) => (e ? rej(e) : res(a.map((x) => ({ address: x.address, family: x.family as 4 | 6 })))))
  );
}

function decodificarCorpo(buf: Buffer, tipo: string): string {
  let cs = /charset\s*=\s*["']?([\w-]+)/i.exec(tipo)?.[1];
  if (!cs) cs = /<meta[^>]+charset\s*=\s*["']?([\w-]+)/i.exec(buf.subarray(0, 4096).toString("latin1"))?.[1];
  try {
    return new TextDecoder(cs ?? "utf-8", { fatal: false }).decode(buf);
  } catch {
    return new TextDecoder("utf-8", { fatal: false }).decode(buf);
  }
}

function umaRequisicao(url: URL, o: Required<Pick<OpcoesLeitor, "maxBytes" | "tempoMs">> & OpcoesLeitor): Promise<{ res: IncomingMessage; corpo: Buffer | null }> {
  const resolver = o.resolver ?? resolverPadrao;
  return new Promise((resolve, reject) => {
    const seguro = url.protocol === "https:";
    const mod = seguro ? https : http;
    let host = url.hostname;
    if (host.startsWith("[")) host = host.slice(1, -1);
    // Conecta no endereço JÁ validado: `lookup` roda dentro do connect e é a única resolução de nomes.
    const lookup = (nome: string, opcoes: { all?: boolean }, cb: (e: Error | null, a?: string | { address: string; family: number }[], f?: number) => void) => {
      resolver(nome).then(
        (lista) => {
          if (!lista.length) return cb(new Error("sem endereço"));
          if (!o.permitirPrivado && lista.some((x) => !ipPublico(x.address))) return cb(new Error("endereço não público"));
          if (opcoes?.all) cb(null, lista);
          else cb(null, lista[0].address, lista[0].family);
        },
        (e) => cb(e instanceof Error ? e : new Error("dns")),
      );
    };
    const req = mod.request(
      {
        protocol: url.protocol,
        hostname: host,
        port: url.port || (seguro ? 443 : 80),
        path: url.pathname + url.search,
        method: "GET",
        agent: false,
        lookup: lookup as never,
        headers: {
          "User-Agent": "maximus-leitor/1.0 (leitor pessoal; texto apenas)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.1",
          "Accept-Encoding": "identity",
          "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.6",
          Connection: "close",
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ res, corpo: null });
        }
        const tipo = String(res.headers["content-type"] ?? "");
        const cod = String(res.headers["content-encoding"] ?? "identity").toLowerCase();
        const tam = Number(res.headers["content-length"] ?? 0);
        if (status !== 200) {
          res.resume();
          return reject(new ErroLeitor(`O site respondeu ${status}.`));
        }
        if (!TIPOS_OK.test(tipo)) {
          res.resume();
          return reject(new ErroLeitor("Esse endereço não é uma página de texto (só leio HTML e texto)."));
        }
        if (cod !== "identity" && cod !== "") {
          res.resume();
          return reject(new ErroLeitor("Resposta comprimida não suportada."));
        }
        if (tam > o.maxBytes) {
          res.resume();
          return reject(new ErroLeitor("Página grande demais."));
        }
        const partes: Buffer[] = [];
        let soma = 0;
        res.on("data", (c: Buffer) => {
          soma += c.length;
          if (soma > o.maxBytes) {
            res.destroy();
            return reject(new ErroLeitor("Página grande demais."));
          }
          partes.push(c);
        });
        res.on("end", () => resolve({ res, corpo: Buffer.concat(partes) }));
        res.on("error", () => reject(new ErroLeitor("A conexão caiu durante a leitura.")));
      },
    );
    req.setTimeout(o.tempoMs, () => req.destroy(new ErroLeitor("O site demorou demais para responder.")));
    req.on("error", (e) => reject(e instanceof ErroLeitor ? e : new ErroLeitor("Não consegui acessar esse endereço.")));
    const total = setTimeout(() => req.destroy(new ErroLeitor("O site demorou demais para responder.")), o.tempoMs + 2000);
    req.on("close", () => clearTimeout(total));
    req.end();
  });
}

export async function lerPagina(entrada: string, op: OpcoesLeitor = {}): Promise<Pagina> {
  const o = { maxBytes: op.maxBytes ?? 3_000_000, tempoMs: op.tempoMs ?? 10_000, ...op };
  const saltos = op.saltos ?? 4;
  let atual = entrada;
  for (let s = 0; s <= saltos; s++) {
    const v = validarUrl(atual, op.portasExtras);
    if ("erro" in v) throw new ErroLeitor(v.erro, 400);
    const { res, corpo } = await umaRequisicao(v.url, o);
    const status = res.statusCode ?? 0;
    if (status >= 300 && status < 400) {
      const loc = res.headers.location;
      if (!loc) throw new ErroLeitor("Redirecionamento sem destino.");
      let prox: URL;
      try {
        prox = new URL(loc, v.url);
      } catch {
        throw new ErroLeitor("Redirecionamento inválido.");
      }
      if (v.url.protocol === "https:" && prox.protocol !== "https:") throw new ErroLeitor("Redirecionamento para http bloqueado.");
      atual = prox.href;
      continue;
    }
    const tipo = String(res.headers["content-type"] ?? "");
    const bruto = decodificarCorpo(corpo!, tipo);
    const ex: Extraido = /^text\/(plain|markdown)/i.test(tipo)
      ? { titulo: v.url.pathname.split("/").filter(Boolean).pop() ?? v.url.hostname, texto: limpar(bruto).replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, 60_000), links: [] }
      : extrairHtml(bruto, v.url.href);
    if (ex.texto.length < 40) throw new ErroLeitor("Não encontrei texto legível nessa página.", 422);
    return { url: v.url.href, titulo: ex.titulo || v.url.hostname, texto: ex.texto, links: ex.links, bytes: corpo!.length };
  }
  throw new ErroLeitor("Redirecionamentos demais.");
}
