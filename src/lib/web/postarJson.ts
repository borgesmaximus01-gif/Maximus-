import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import https from "node:https";
import { ipPublico, validarUrl } from "./rede";

/**
 * POST de JSON para um servidor externo (usado pelo cliente MCP), com as mesmas defesas do leitor de páginas: URL validada,
 * resolução de nomes feita aqui e o endereço validado é o usado para conectar (sem janela de DNS rebinding), só HTTPS, sem
 * redirecionamento, corpo e tempo com teto. A resposta só é aceita como JSON ou como evento SSE (usa o último `data:`).
 */
export type OpcoesPost = {
  tempoMs?: number;
  maxBytes?: number;
  /** só para testes */
  resolver?: (host: string) => Promise<{ address: string; family: 4 | 6 }[]>;
  /** só para testes */
  permitirPrivado?: boolean;
  /** só para testes */
  portasExtras?: number[];
  /** só para testes: aceita http */
  permitirHttp?: boolean;
};
export class ErroPost extends Error {}

const padrao = (host: string) =>
  new Promise<{ address: string; family: 4 | 6 }[]>((res, rej) => dnsLookup(host, { all: true, verbatim: true }, (e, a: LookupAddress[]) => (e ? rej(e) : res(a.map((x) => ({ address: x.address, family: x.family as 4 | 6 }))))));

export function lerCorpoJson(texto: string, tipo: string): unknown {
  if (/text\/event-stream/i.test(tipo)) {
    const dados = texto.split(/\r?\n/).filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trim());
    return JSON.parse(dados[dados.length - 1] ?? "null");
  }
  return JSON.parse(texto);
}

export async function postarJson(entrada: string, corpo: unknown, op: OpcoesPost = {}): Promise<unknown> {
  const v = validarUrl(entrada, op.portasExtras);
  if ("erro" in v) throw new ErroPost(v.erro);
  const url = v.url;
  if (url.protocol !== "https:" && !op.permitirHttp) throw new ErroPost("Só aceito HTTPS.");
  const resolver = op.resolver ?? padrao;
  const maxBytes = op.maxBytes ?? 1_000_000;
  const tempoMs = op.tempoMs ?? 20_000;
  const dados = Buffer.from(JSON.stringify(corpo));
  const modulo = url.protocol === "https:" ? https : (await import("node:http")).default;
  return new Promise((resolve, reject) => {
    let host = url.hostname;
    if (host.startsWith("[")) host = host.slice(1, -1);
    const lookup = (nome: string, o: { all?: boolean }, cb: (e: Error | null, a?: string | { address: string; family: number }[], f?: number) => void) => {
      resolver(nome).then(
        (lista) => {
          if (!lista.length) return cb(new Error("sem endereço"));
          if (!op.permitirPrivado && lista.some((x) => !ipPublico(x.address))) return cb(new Error("endereço não público"));
          if (o?.all) cb(null, lista);
          else cb(null, lista[0].address, lista[0].family);
        },
        (e) => cb(e instanceof Error ? e : new Error("dns")),
      );
    };
    const req = (modulo as typeof https).request(
      {
        protocol: url.protocol,
        hostname: host,
        port: url.port || (url.protocol === "https:" ? 443 : 80),
        path: url.pathname + url.search,
        method: "POST",
        agent: false,
        lookup: lookup as never,
        headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "Content-Length": String(dados.length), "Accept-Encoding": "identity", "User-Agent": "maximus-mcp/1.0", Connection: "close" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const tipo = String(res.headers["content-type"] ?? "");
        if (status < 200 || status >= 300) {
          res.resume();
          return reject(new ErroPost(`O servidor respondeu ${status}.`));
        }
        if (!/application\/json|text\/event-stream/i.test(tipo)) {
          res.resume();
          return reject(new ErroPost("O servidor não respondeu JSON."));
        }
        const partes: Buffer[] = [];
        let soma = 0;
        res.on("data", (c: Buffer) => {
          soma += c.length;
          if (soma > maxBytes) {
            res.destroy();
            return reject(new ErroPost("Resposta grande demais."));
          }
          partes.push(c);
        });
        res.on("end", () => {
          try {
            resolve(lerCorpoJson(Buffer.concat(partes).toString("utf8"), tipo));
          } catch {
            reject(new ErroPost("Resposta fora do formato."));
          }
        });
        res.on("error", () => reject(new ErroPost("A conexão caiu.")));
      },
    );
    req.setTimeout(tempoMs, () => req.destroy(new ErroPost("O servidor demorou demais.")));
    req.on("error", (e) => reject(e instanceof ErroPost ? e : new ErroPost("Não consegui acessar o servidor.")));
    req.write(dados);
    req.end();
  });
}
