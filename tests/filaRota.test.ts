import { afterEach, describe, expect, it, vi } from "vitest";

const pedido = (corpo: unknown) => new Request("http://localhost/api/fila", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" }, body: JSON.stringify(corpo) });

describe("/api/fila", () => {
  afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });
  it("recusa com 503 quando o portão de acesso está desligado", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", "");
    const { POST } = await import("@/app/api/fila/route");
    const r = await POST(pedido({ op: "listar" }));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/portão/);
  });
  it("com o portão ligado mas sem Blob, responde 503 sem tocar no armazenamento", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", "uma-senha-bem-longa-123");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "");
    vi.stubEnv("BLOB_STORE_ID", "");
    const { POST } = await import("@/app/api/fila/route");
    const r = await POST(pedido({ op: "listar" }));
    expect(r.status).toBe(503);
    expect((await r.json()).error).toMatch(/ligada/);
  });
  it("valida o pedido antes de qualquer coisa", async () => {
    vi.stubEnv("MAXIMUS_ACESSO", "uma-senha-bem-longa-123");
    vi.stubEnv("BLOB_READ_WRITE_TOKEN", "token-de-teste-123");
    const { POST } = await import("@/app/api/fila/route");
    expect((await POST(pedido({ op: "apagar-tudo" }))).status).toBe(400);
  });
});
