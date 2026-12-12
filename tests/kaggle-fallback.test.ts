import { describe, expect, it, vi, afterEach } from "vitest";
import { reunirVozes, conselhoDosCabecalhos, H_CONSELHO } from "@/lib/conselho";
import { POST } from "@/app/api/no/route";

const TOKEN = "T".repeat(32);
const URL_OK = "https://uso-gato-azul.trycloudflare.com";
afterEach(() => vi.restoreAllMocks());

describe("sessão do Kaggle cai: o conselho segue", () => {
  it("a voz kaggle falha (túnel morto) e uma reserva assume, com a troca registrada", async () => {
    const h = new Headers({
      [H_CONSELHO]: JSON.stringify({ k: { kaggle: `${URL_OK}|${TOKEN}`, groq: "g".repeat(20) }, m: [["kaggle", "gpt-oss-20b"]], s: 1, r: [["groq", "openai/gpt-oss-20b"]] }),
    });
    const c = conselhoDosCabecalhos(h);
    if (c === null || c === "invalido") throw new Error("conselho inválido");
    vi.spyOn(globalThis, "fetch").mockImplementation(async (u) => {
      if (String(u).includes("trycloudflare.com")) return new Response("tunnel gone", { status: 530 });
      return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: "resposta da reserva" } }] })}\n\ndata: [DONE]\n\n`, { status: 200 });
    });
    const r = await reunirVozes(c, [{ role: "user", content: "oi" }], new AbortController().signal, 100);
    expect(r.respostas).toHaveLength(1);
    expect(r.respostas[0].modelo).toBe("groq · openai/gpt-oss-20b");
    expect(r.trocas[0]).toMatchObject({ de: "kaggle · gpt-oss-20b", para: "groq · openai/gpt-oss-20b" });
  });
});

describe("/api/no", () => {
  const req = (corpo: unknown, extra: Record<string, string> = {}) =>
    new Request("https://max.test/api/no", { method: "POST", headers: { "content-type": "application/json", host: "max.test", ...extra }, body: JSON.stringify(corpo) });

  it("sondar recusa endereço fora do túnel sem chamar a rede", async () => {
    const f = vi.spyOn(globalThis, "fetch");
    const r = await POST(req({ op: "sondar", chave: `https://169.254.169.254|${TOKEN}` }, { origin: "https://max.test" }));
    expect(r.status).toBe(400);
    expect(f).not.toHaveBeenCalled();
  });
  it("sondar de outra origem é recusado", async () => {
    expect((await POST(req({ op: "sondar", chave: `${URL_OK}|${TOKEN}` }, { origin: "https://evil.test" }))).status).toBe(403);
  });
  it("sondar devolve só o estado validado do nó", async () => {
    const f = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ vivo: true, modelo: "gpt-oss-20b", hardware: { gpus: [{ nome: "T4", vram_mib: 15360 }], ram_mib: 29000, cpus: 4 }, segredo: "x" }), { status: 200 }));
    const r = await POST(req({ op: "sondar", chave: `${URL_OK}|${TOKEN}` }, { origin: "https://max.test" }));
    const j = await r.json();
    expect(j.vivo).toBe(true);
    expect(j.segredo).toBeUndefined();
    expect(String(f.mock.calls[0][0])).toBe(`${URL_OK}/maximus/estado`);
    expect((f.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe(`Bearer ${TOKEN}`);
  });
  it("nó fora do ar vira vivo:false, nó que recusa o token vira 401", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(new Response("{}", { status: 401 }));
    const a = await POST(req({ op: "sondar", chave: `${URL_OK}|${TOKEN}` }, { origin: "https://max.test" }));
    expect((await a.json()).vivo).toBe(false);
    const b = await POST(req({ op: "sondar", chave: `${URL_OK}|${TOKEN}` }, { origin: "https://max.test" }));
    expect(b.status).toBe(401);
  });
  it("registro sem Blob configurado responde 503 (sem exigir Origin: quem registra é o notebook)", async () => {
    const r = await POST(req({ op: "registrar", id: "a".repeat(32), auth: "b".repeat(64), url: URL_OK }));
    expect(r.status).toBe(503);
  });
});
