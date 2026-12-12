import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VOZ_PADRAO, corpoElevenLabs, dividirFala, escolherVozNavegador, falarVoz, lerVoz, listarVozes, normalizarVoz, pararVoz, salvarVoz, ultimoErroVoz } from "@/lib/voz";

const CHAVE = "xi-chave-de-teste-123456";

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
});
afterEach(() => {
  pararVoz();
  vi.unstubAllGlobals();
});

describe("configuração da voz", () => {
  it("sem chave, ElevenLabs volta para o navegador; chave com espaço ou lixo é recusada", () => {
    expect(normalizarVoz({ motor: "elevenlabs" }).motor).toBe("navegador");
    expect(normalizarVoz({ motor: "elevenlabs", chave: "com espaço dentro 123" }).chave).toBe("");
    expect(normalizarVoz({ motor: "elevenlabs", chave: CHAVE })).toMatchObject({ motor: "elevenlabs", chave: CHAVE, voz: VOZ_PADRAO.voz });
  });
  it("limita velocidade, ignora voz e modelo inválidos", () => {
    expect(normalizarVoz({ velocidade: 5 }).velocidade).toBe(1.2);
    expect(normalizarVoz({ velocidade: 0.1 }).velocidade).toBe(0.7);
    expect(normalizarVoz({ velocidade: "x" }).velocidade).toBe(VOZ_PADRAO.velocidade);
    expect(normalizarVoz({ voz: "../../etc/passwd" }).voz).toBe(VOZ_PADRAO.voz);
    expect(normalizarVoz({ modelo: "qualquer-coisa" }).modelo).toBe(VOZ_PADRAO.modelo);
    expect(normalizarVoz("lixo")).toEqual(VOZ_PADRAO);
  });
  it("salva e lê do armazenamento do navegador", () => {
    salvarVoz({ motor: "elevenlabs", chave: CHAVE, velocidade: 1.05 });
    expect(lerVoz()).toMatchObject({ motor: "elevenlabs", chave: CHAVE, velocidade: 1.05 });
  });
  it("o corpo do pedido usa voz firme (estabilidade alta) e a velocidade escolhida", () => {
    const c = normalizarVoz({ motor: "elevenlabs", chave: CHAVE, velocidade: 0.9 });
    const b = corpoElevenLabs("Olá.", c);
    expect(b).toMatchObject({ text: "Olá.", model_id: c.modelo, voice_settings: { stability: 0.6, speed: 0.9 } });
  });
});

describe("dividirFala", () => {
  it("corta em frases e junta as curtas até o limite", () => {
    const p = dividirFala("Primeira frase. Segunda frase! Terceira?", 20);
    expect(p).toEqual(["Primeira frase.", "Segunda frase!", "Terceira?"]);
    expect(dividirFala("Oi. Tudo bem?", 260)).toEqual(["Oi. Tudo bem?"]);
  });
  it("parte frase gigante sem cortar palavra e sem perder texto", () => {
    const longa = Array.from({ length: 80 }, (_, i) => `palavra${i}`).join(" ");
    const p = dividirFala(longa, 100);
    expect(p.every((x) => x.length <= 100)).toBe(true);
    expect(p.join(" ")).toBe(longa);
  });
  it("vazio vira lista vazia", () => {
    expect(dividirFala("   ")).toEqual([]);
  });
});

describe("escolherVozNavegador", () => {
  const v = (name: string, lang: string) => ({ name, lang });
  it("prefere neural pt-BR masculina; não devolve voz de outro idioma", () => {
    const lista = [v("Samantha", "en-US"), v("Microsoft Maria", "pt-BR"), v("Microsoft Antonio Online (Natural) - Portuguese (Brazil)", "pt-BR"), v("Joana", "pt-PT")];
    expect(escolherVozNavegador(lista)?.name).toContain("Antonio");
    expect(escolherVozNavegador([v("Samantha", "en-US")])).toBeNull();
    expect(escolherVozNavegador([])).toBeNull();
  });
});

describe("falarVoz com ElevenLabs", () => {
  it("chave recusada: avisa o motivo, cai para a voz do aparelho e a fala termina", async () => {
    salvarVoz({ motor: "elevenlabs", chave: CHAVE });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    await new Promise<void>((fim) => falarVoz("Teste de voz.", { onFim: fim }));
    expect(ultimoErroVoz()).toBe("ElevenLabs: chave recusada");
  });
  it("manda a chave só no cabeçalho para api.elevenlabs.io e toca cada frase em ordem", async () => {
    salvarVoz({ motor: "elevenlabs", chave: CHAVE });
    const chamadas: { url: string; chave: string; texto: string }[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      chamadas.push({ url, chave: (init.headers as Record<string, string>)["xi-api-key"], texto: JSON.parse(init.body as string).text });
      return new Response(new Blob(["mp3"]), { status: 200 });
    }));
    const tocados: string[] = [];
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }));
    vi.stubGlobal("Audio", class {
      onended: (() => void) | null = null;
      onerror: (() => void) | null = null;
      constructor(public src: string) {}
      play() {
        tocados.push(this.src);
        queueMicrotask(() => this.onended?.());
        return Promise.resolve();
      }
      pause() {}
    });
    await new Promise<void>((fim) => falarVoz("Primeira frase aqui. Segunda frase aqui.", { onFim: fim }));
    expect(ultimoErroVoz()).toBe("");
    expect(chamadas).toHaveLength(1); // as duas frases curtas viram um áudio só
    expect(chamadas[0].url).toMatch(/^https:\/\/api\.elevenlabs\.io\/v1\/text-to-speech\/[A-Za-z0-9]+\?output_format=mp3_/);
    expect(chamadas[0].chave).toBe(CHAVE);
    expect(chamadas[0].url).not.toContain(CHAVE);
    expect(tocados).toHaveLength(1);
  });
  it("parar() corta a fala sem chamar onFim", async () => {
    salvarVoz({ motor: "elevenlabs", chave: CHAVE });
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => undefined)));
    const fim = vi.fn();
    const f = falarVoz("Uma frase que nunca chega.", { onFim: fim });
    f.parar();
    await new Promise((r) => setTimeout(r, 20));
    expect(fim).not.toHaveBeenCalled();
  });
});

describe("listarVozes", () => {
  it("lê as vozes da conta e recusa chave inválida sem chamar a rede", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({ voices: [{ voice_id: "abcdefghij12", name: "Daniel", labels: { accent: "british", gender: "male" } }, { voice_id: "../x", name: "ruim" }] }), { status: 200 }));
    vi.stubGlobal("fetch", f);
    await expect(listarVozes("curta")).rejects.toThrow();
    expect(f).not.toHaveBeenCalled();
    const v = await listarVozes(CHAVE);
    expect(v).toEqual([{ id: "abcdefghij12", nome: "Daniel", descricao: "british, male" }]);
  });
  it("401 vira mensagem clara", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 401 })));
    await expect(listarVozes(CHAVE)).rejects.toThrow(/recusou a chave/);
  });
});
