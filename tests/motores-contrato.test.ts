import { afterAll, beforeAll, describe, expect, it } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { baseDe, conversarNoMotor, escolherMotor, medirMotor, ranquear, sondar, type MotorId } from "@/lib/motores/motores";

/**
 * Contrato em rede de verdade: servidores HTTP reais em localhost falando os formatos do Ollama (/api/tags) e da API OpenAI
 * (/v1/models e /v1/chat/completions com SSE), como llama.cpp, vLLM e SGLang. Isto NÃO prova um motor real (não há Ollama/GPU neste ambiente):
 * prova que o cliente do Maximus fala o protocolo certo. A prova com motor real é `npx tsx scripts/provar-motores.mts` na máquina do dono.
 */
function servidor(modelos: string[], formato: "ollama" | "openai", atraso = 0) {
  const s = http.createServer((req, res) => {
    if (req.url === "/api/tags" && formato === "ollama") { res.setHeader("content-type", "application/json"); return void res.end(JSON.stringify({ models: modelos.map((name) => ({ name })) })); }
    if (req.url === "/v1/models" && formato === "openai") { res.setHeader("content-type", "application/json"); return void res.end(JSON.stringify({ data: modelos.map((id) => ({ id })) })); }
    if (req.url === "/v1/chat/completions" && req.method === "POST") {
      res.writeHead(200, { "content-type": "text/event-stream" });
      const pedacos = ["1, 2, ", "3, 4, ", "5"];
      let i = 0;
      const t = setInterval(() => {
        if (i < pedacos.length) res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: pedacos[i++] } }] })}\n\n`);
        else { res.write("data: [DONE]\n\n"); res.end(); clearInterval(t); }
      }, atraso);
      return;
    }
    res.statusCode = 404; res.end();
  });
  return new Promise<{ s: http.Server; porta: number }>((ok) => s.listen(0, "127.0.0.1", () => ok({ s, porta: (s.address() as AddressInfo).port })));
}

const rotas: Partial<Record<MotorId, number>> = {};
const redirecionar = (u: string | URL, i?: RequestInit) => {
  const url = String(u);
  const id = (["ollama", "llamacpp", "vllm", "sglang"] as MotorId[]).find((m) => url.startsWith(baseDe(m)))!;
  const porta = rotas[id];
  if (!porta) return Promise.reject(new TypeError("fetch failed"));
  return fetch(url.replace(baseDe(id), `http://127.0.0.1:${porta}`), i);
};
const abertos: http.Server[] = [];
beforeAll(async () => {
  const a = await servidor(["llama3.2:3b"], "ollama", 5);
  const b = await servidor(["qwen2.5-7b"], "openai", 20);
  abertos.push(a.s, b.s);
  rotas.ollama = a.porta; rotas.llamacpp = b.porta;
});
afterAll(() => { for (const s of abertos) s.close(); });

describe("contrato dos motores locais (HTTP real em localhost)", () => {
  it("sonda cada formato e acusa o motor que não está ligado", async () => {
    expect(await sondar("ollama", redirecionar as never)).toMatchObject({ disponivel: true, modelos: ["llama3.2:3b"] });
    expect(await sondar("llamacpp", redirecionar as never)).toMatchObject({ disponivel: true, modelos: ["qwen2.5-7b"] });
    expect(await sondar("vllm", redirecionar as never)).toMatchObject({ disponivel: false });
  });
  it("conversa em streaming (SSE) e devolve o texto inteiro", async () => {
    const partes: string[] = [];
    const t = await conversarNoMotor("llamacpp", "qwen2.5-7b", [{ role: "user", content: "oi" }], (d) => partes.push(d), undefined, redirecionar as never);
    expect(partes.length).toBe(3);
    expect(t).toBe("1, 2, 3, 4, 5");
  });
  it("mede e ranqueia: o motor mais rápido vem primeiro", async () => {
    const conv: typeof conversarNoMotor = (id, m, msgs, on, sinal) => conversarNoMotor(id, m, msgs, on, sinal, redirecionar as never);
    const medidas = [await medirMotor("llamacpp", "qwen2.5-7b", conv), await medirMotor("ollama", "llama3.2:3b", conv)];
    expect(medidas.every((m) => m.ok && m.msPrimeiro !== null)).toBe(true);
    expect(ranquear(medidas)[0].motor).toBe("ollama");
  });
  it("fallback: desligando o motor preferido, o roteador troca para o seguinte e a conversa continua", async () => {
    const cfg = { ordem: ["ollama", "llamacpp"] as MotorId[], modelos: {} };
    const todos = async () => Promise.all((["ollama", "llamacpp", "vllm", "sglang"] as MotorId[]).map((id) => sondar(id, redirecionar as never)));
    expect(escolherMotor(cfg, await todos(), false)).toMatchObject({ motor: "ollama", fallback: false });
    const guardado = rotas.ollama; delete rotas.ollama; // "desconecta" o Ollama
    try {
      const e = escolherMotor(cfg, await todos(), false);
      expect(e).toMatchObject({ motor: "llamacpp", fallback: true });
      expect(e!.saltados[0].motor).toBe("ollama");
      const t = await conversarNoMotor(e!.motor as MotorId, e!.modelo!, [{ role: "user", content: "oi" }], () => {}, undefined, redirecionar as never);
      expect(t).toContain("1, 2");
    } finally { rotas.ollama = guardado; }
  });
});
