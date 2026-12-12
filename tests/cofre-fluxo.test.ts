import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { validateMnemonic } from "@scure/bip39";
import { wordlist } from "@scure/bip39/wordlists/portuguese.js";

/**
 * Fluxo completo do cofre v2, de ponta a ponta: o cliente (cofreCliente) fala com a rota real (/api/cofre)
 * através de um fetch de mentira; o Vercel Blob é trocado por um mapa em memória e o localStorage por um Map.
 * Cobre criar, entrar, sincronizar, trocar senha (a antiga deixa de abrir), recuperar pela frase,
 * proteção contra sobrescrever um cofre existente e migração de um cofre v1.
 */
// Argon2id (64 MiB) e a prova de trabalho tornam cada passo deliberadamente lento
vi.setConfig({ testTimeout: 120_000 });

const blob = new Map<string, string>();
vi.mock("@vercel/blob", () => ({
  get: async (caminho: string) => (blob.has(caminho) ? { statusCode: 200, stream: new Response(blob.get(caminho)!).body } : null),
  put: async (caminho: string, corpo: string) => void blob.set(caminho, corpo),
  del: async (caminho: string) => void blob.delete(caminho),
}));

const memoria = new Map<string, string>();
type Cliente = typeof import("@/lib/cofreCliente");
type Conf = typeof import("@/lib/conexoes");
let cli: Cliente;
let conf: Conf;
let cofre: typeof import("@/lib/cofre");
let fetchOriginal: typeof fetch;

beforeAll(async () => {
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "teste");
  vi.stubEnv("MAXIMUS_RATE_COFRE", "100000");
  (globalThis as { localStorage?: unknown }).localStorage = {
    getItem: (k: string) => memoria.get(k) ?? null,
    setItem: (k: string, v: string) => void memoria.set(k, v),
    removeItem: (k: string) => void memoria.delete(k),
  };
  const { POST } = await import("@/app/api/cofre/route");
  fetchOriginal = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: RequestInit) =>
    POST(new Request("http://localhost/api/cofre", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost" }, body: init.body }))) as typeof fetch;
  cli = await import("@/lib/cofreCliente");
  conf = await import("@/lib/conexoes");
  cofre = await import("@/lib/cofre");
});
afterAll(() => {
  globalThis.fetch = fetchOriginal;
  vi.unstubAllEnvs();
});
beforeEach(() => {
  memoria.clear();
  blob.clear();
});

const SENHA = "cavalo bateria grampo correto";
const NOVA = "outra senha bem comprida 2";

describe("cofre v2 — fluxo completo", () => {
  it("cria, mostra a frase, guarda no servidor só texto cifrado e abre em outro aparelho", async () => {
    const { frase } = await cli.criarCofre("Ana", SENHA, '{"meta":"segredo-unico-7431"}', true);
    expect(frase.split(" ")).toHaveLength(24);
    expect(conf.lerConexoes().cofre).toMatchObject({ nome: "Ana", auto: true, versao: 1 });
    // nada do que foi guardado no servidor revela a senha, a frase ou os dados
    const guardado = [...blob.values()].join("\n");
    expect(blob.size).toBe(2); // índice + cofre
    for (const segredo of [SENHA, frase, "segredo-unico-7431"]) expect(guardado).not.toContain(segredo);
    // "outro aparelho": mesmo nome e senha, sem nada local
    memoria.clear();
    const r = await cli.entrarCofre("  ana ", SENHA, false);
    expect(r.texto).toBe('{"meta":"segredo-unico-7431"}');
    expect(r.fraseNova).toBeUndefined();
    expect(conf.lerConexoes().cofre?.versao).toBe(1);
  });

  it("senha errada não abre nada", async () => {
    await cli.criarCofre("Ana", SENHA, "dados", true);
    memoria.clear();
    await expect(cli.entrarCofre("Ana", "uma senha errada mas longa", false)).rejects.toThrow(/não encontrado|conferem/i);
    expect(conf.lerConexoes().cofre).toBeUndefined();
  });

  it("sincroniza: envia versão nova e puxa só quando há versão mais nova; conflito é detectado", async () => {
    await cli.criarCofre("Ana", SENHA, "v1", true);
    expect(await cli.enviarCofre("v2")).toBe(2);
    expect(await cli.puxarCofre()).toBeNull(); // nada mais novo
    expect(await cli.puxarCofre(true)).toBe("v2");
    // outro aparelho grava; este ainda acha que está na versão 2
    const aqui = conf.lerConexoes();
    memoria.clear();
    await cli.entrarCofre("Ana", SENHA, false);
    expect(await cli.enviarCofre("do outro aparelho")).toBe(3);
    memoria.set("maximus.conexoes.v1", JSON.stringify(aqui));
    await expect(cli.enviarCofre("tarde demais")).rejects.toBeInstanceOf(cli.Conflito);
    expect(await cli.puxarCofre()).toBe("do outro aparelho");
  });

  it("criar de novo com o mesmo nome e senha NÃO sobrescreve o cofre existente", async () => {
    await cli.criarCofre("Ana", SENHA, "dados originais", true);
    memoria.clear();
    await expect(cli.criarCofre("Ana", SENHA, "outros dados", true)).rejects.toThrow(/Já existe um cofre/);
    memoria.clear();
    expect((await cli.entrarCofre("Ana", SENHA, false)).texto).toBe("dados originais");
  });

  it("trocar a senha: a nova abre, a antiga deixa de abrir e a frase continua valendo", async () => {
    const { frase } = await cli.criarCofre("Ana", SENHA, "meus dados", true);
    await expect(cli.trocarSenha("Ana", "senha atual errada ok", NOVA)).rejects.toThrow(/não confere/);
    await expect(cli.trocarSenha("Ana", SENHA, SENHA)).rejects.toThrow(/diferente/);
    await cli.trocarSenha("Ana", SENHA, NOVA);
    memoria.clear();
    expect((await cli.entrarCofre("Ana", NOVA, false)).texto).toBe("meus dados");
    memoria.clear();
    await expect(cli.entrarCofre("Ana", SENHA, false)).rejects.toThrow(/não encontrado|conferem/i);
    // a frase reabre o cofre sem senha nenhuma
    memoria.clear();
    expect(await cli.recuperarCofre(frase, "Ana", "terceira senha bem longa 3", false)).toBe("meus dados");
    memoria.clear();
    expect((await cli.entrarCofre("Ana", "terceira senha bem longa 3", false)).texto).toBe("meus dados");
  });

  it("recuperar pela frase: recusa frase errada e senha fraca", async () => {
    const { frase } = await cli.criarCofre("Ana", SENHA, "dados", true);
    memoria.clear();
    const trocada = frase.split(" ");
    // trocar uma palavra deixa o checksum (8 bits) válido por acaso em 1 de 256 casos; escolhe uma troca que o invalida
    trocada[3] = wordlist.find((w) => w !== trocada[3] && !validateMnemonic([...trocada.slice(0, 3), w, ...trocada.slice(4)].join(" "), wordlist))!;
    await expect(cli.recuperarCofre(trocada.join(" "), "Ana", NOVA, false)).rejects.toThrow(/não confere/);
    await expect(cli.recuperarCofre(frase, "Ana", "curta", false)).rejects.toThrow(/pelo menos/);
    expect(conf.lerConexoes().cofre).toBeUndefined();
  });

  it("migra um cofre v1 (PBKDF2) sem perder dados, remove o registro antigo e entrega a frase nova", async () => {
    const k = await cofre.derivarChavesV1("Beto", SENHA);
    const ivB = crypto.getRandomValues(new Uint8Array(12));
    const cifrado = await crypto.subtle.encrypt({ name: "AES-GCM", iv: ivB }, k.chave, new TextEncoder().encode("dados antigos"));
    const iv = Buffer.from(ivB).toString("base64");
    const carga = Buffer.from(cifrado).toString("base64");
    const registroV1 = { v: 1, authHash: await cofre.sha256Hex(k.auth), iv, dados: carga, versao: 4, atualizado: Date.now() };
    blob.set(`cofre/${k.id}.json`, JSON.stringify(registroV1));
    const r = await cli.entrarCofre("Beto", SENHA, true);
    expect(r.texto).toBe("dados antigos");
    expect(r.fraseNova?.split(" ")).toHaveLength(24);
    expect(blob.has(`cofre/${k.id}.json`)).toBe(false); // registro v1 apagado
    // agora abre como v2
    memoria.clear();
    expect((await cli.entrarCofre("Beto", SENHA, false)).texto).toBe("dados antigos");
  });
});
