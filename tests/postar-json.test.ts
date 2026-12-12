import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, describe, expect, it } from "vitest";
import { ErroPost, lerCorpoJson, postarJson } from "../src/lib/web/postarJson";

describe("POST de JSON seguro (cliente MCP)", () => {
  const srv = http.createServer((req, res) => {
    let b = "";
    req.on("data", (c) => (b += c));
    req.on("end", () => {
      if (req.url === "/redir") return (res.writeHead(302, { Location: "http://127.0.0.1/x" }), res.end());
      if (req.url === "/html") return (res.writeHead(200, { "Content-Type": "text/html" }), res.end("<p>oi</p>"));
      if (req.url === "/sse") return (res.writeHead(200, { "Content-Type": "text/event-stream" }), res.end('event: message\ndata: {"result":{"ok":1}}\n\n'));
      if (req.url === "/grande") return (res.writeHead(200, { "Content-Type": "application/json" }), res.end("x".repeat(2000)));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ eco: JSON.parse(b) }));
    });
  });
  const pronto = new Promise<number>((r) => srv.listen(0, "127.0.0.1", () => r((srv.address() as AddressInfo).port)));
  afterAll(() => void srv.close());
  const teste = (porta: number) => ({ permitirPrivado: true, permitirHttp: true, portasExtras: [porta], resolver: async () => [{ address: "127.0.0.1", family: 4 as const }] });

  it("recusa o que não é HTTPS público, mesmo por nome que resolve para rede interna", async () => {
    await expect(postarJson("http://exemplo.com/x", {})).rejects.toThrow(/HTTPS/);
    await expect(postarJson("https://127.0.0.1/x", {})).rejects.toBeInstanceOf(ErroPost);
    await expect(postarJson("https://servidor.local/x", {})).rejects.toBeInstanceOf(ErroPost);
    await expect(postarJson("https://exemplo.com/x", {}, { resolver: async () => [{ address: "10.0.0.5", family: 4 }] })).rejects.toBeInstanceOf(ErroPost);
  });
  it("envia JSON e lê JSON, SSE; recusa redirecionamento, HTML e resposta grande", async () => {
    const p = await pronto;
    const base = `http://exemplo.com:${p}`;
    expect(await postarJson(`${base}/ok`, { a: 1 }, teste(p))).toEqual({ eco: { a: 1 } });
    expect(await postarJson(`${base}/sse`, {}, teste(p))).toEqual({ result: { ok: 1 } });
    await expect(postarJson(`${base}/redir`, {}, teste(p))).rejects.toThrow(/302/);
    await expect(postarJson(`${base}/html`, {}, teste(p))).rejects.toThrow(/JSON/);
    await expect(postarJson(`${base}/grande`, {}, { ...teste(p), maxBytes: 100 })).rejects.toThrow(/grande/);
  });
  it("lerCorpoJson usa o último evento data:", () => {
    expect(lerCorpoJson('data: {"a":1}\n\ndata: {"a":2}\n', "text/event-stream")).toEqual({ a: 2 });
  });
});
