import { describe, expect, it } from "vitest";
import {
  DIFICULDADE_POW,
  PedidoCofre,
  RegistroCofre,
  bitsZero,
  cargaDoRegistro,
  chaveDeCrua,
  chavesCofre,
  chavesIndice,
  cifrar,
  decifrar,
  derivarChavesV1,
  desembrulharSemente,
  embrulharSemente,
  fraseValida,
  iguais,
  mestreDaSenha,
  minerar,
  normalizarFrase,
  padme,
  novaSemente,
  provaValida,
  sementeDaFrase,
  senhaFraca,
  sha256Hex,
} from "@/lib/cofre";

const H = "a".repeat(64);
const POW = { p: "AAAAAAAAAAA", b: 1, n: 0 };

describe("cofre v2 — pedido e registro", () => {
  it("valida o pedido com lista fechada de campos e prova de trabalho obrigatória", () => {
    expect(PedidoCofre.safeParse({ op: "ler", id: H, auth: H, pow: POW }).success).toBe(true);
    expect(PedidoCofre.safeParse({ op: "ler", id: H, auth: H }).success).toBe(false); // sem pow
    expect(PedidoCofre.safeParse({ op: "ler", id: "../x", auth: H, pow: POW }).success).toBe(false);
    expect(PedidoCofre.safeParse({ op: "ler", id: H, auth: H, pow: POW, extra: 1 }).success).toBe(false);
    expect(PedidoCofre.safeParse({ op: "apagar", id: H, auth: H, pow: POW }).success).toBe(true);
    expect(PedidoCofre.safeParse({ op: "gravar", id: H, auth: H, iv: "AAAAAAAAAAAAAAAA", carga: "QUJD", versaoAnterior: 0, pow: POW }).success).toBe(true);
    expect(PedidoCofre.safeParse({ op: "gravar", id: H, auth: H, iv: "AAAAAAAAAAAAAAAA", carga: "<script>", versaoAnterior: 0, pow: POW }).success).toBe(false);
    expect(PedidoCofre.safeParse({ op: "gravar", id: H, auth: H, iv: "AAAAAAAAAAAAAAAA", carga: "QUJD", versaoAnterior: 0, pow: { p: "x", b: 1, n: 0 } }).success).toBe(false);
  });

  it("lê registros v2 e migra registros v1 antigos para a mesma forma", () => {
    const v2 = RegistroCofre.safeParse({ v: 2, authHash: H, iv: "AAAAAAAAAAAAAAAA", carga: "QUJD", versao: 1, atualizado: 1 });
    const v1 = RegistroCofre.safeParse({ v: 1, authHash: H, iv: "AAAAAAAAAAAAAAAA", dados: "QUJD", versao: 1, atualizado: 1 });
    expect(v2.success && v1.success).toBe(true);
    if (v1.success) expect(cargaDoRegistro(v1.data).carga).toBe("QUJD");
    expect(RegistroCofre.safeParse({ v: 3, authHash: H, iv: "A", carga: "QUJD", versao: 1, atualizado: 1 }).success).toBe(false);
  });
});

describe("cofre v2 — frase de recuperação (BIP39, 24 palavras)", () => {
  it("gera 24 palavras com dígito verificador e volta à mesma semente", () => {
    const s = novaSemente();
    expect(s.frase.split(" ")).toHaveLength(24);
    expect(s.bytes).toHaveLength(32);
    expect(fraseValida(s.frase)).toBe(true);
    const volta = sementeDaFrase(s.frase);
    expect([...volta]).toEqual([...s.bytes]);
    // tolera espaços e maiúsculas
    expect([...sementeDaFrase(normalizarFrase("  " + s.frase.toUpperCase() + "  "))]).toEqual([...s.bytes]);
  });

  it("rejeita frase com palavra trocada (checksum não bate)", () => {
    const s = novaSemente();
    const palavras = s.frase.split(" ");
    palavras[0] = palavras[0] === "abaixo" ? "zumbi" : "abaixo";
    expect(fraseValida(palavras.join(" "))).toBe(false);
    expect(() => sementeDaFrase(palavras.join(" "))).toThrow();
  });
});

describe("cofre v2 — envelope de chaves", () => {
  it("a senha abre o índice, que guarda a semente; a semente abre o cofre", async () => {
    const semente = novaSemente().bytes;
    const mestre = await mestreDaSenha("Maximus", "frase longa e secreta");
    const mestreIgual = await mestreDaSenha("  maximus ", "frase longa e secreta"); // normaliza nome
    const mestreOutra = await mestreDaSenha("maximus", "outra senha bem diferente");
    expect([...mestre]).toEqual([...mestreIgual]);
    expect([...mestre]).not.toEqual([...mestreOutra]);

    const ix = await chavesIndice(mestre);
    expect(ix.pid).toMatch(/^[0-9a-f]{64}$/);
    expect(ix.pid).not.toBe(ix.pauth);
    const emb = await embrulharSemente(ix.wrap, semente);
    expect([...(await desembrulharSemente(ix.wrap, emb.iv, emb.carga))]).toEqual([...semente]);
    const ixErrada = await chavesIndice(mestreOutra);
    await expect(desembrulharSemente(ixErrada.wrap, emb.iv, emb.carga)).rejects.toThrow();

    const vc = await chavesCofre(semente);
    expect(vc.vid).toMatch(/^[0-9a-f]{64}$/);
    expect(vc.vid).not.toBe(ix.pid); // endereços do índice e do cofre são distintos
    const { iv, carga } = await cifrar(vc.chave, "backup com acentuação ✓");
    expect(await decifrar(vc.chave, iv, carga)).toBe("backup com acentuação ✓");
    const reaberta = await chaveDeCrua(vc.chaveCrua);
    expect(await decifrar(reaberta, iv, carga)).toBe("backup com acentuação ✓");
    // a frase chega à mesma chave do cofre
    const vc2 = await chavesCofre(semente);
    expect(vc2.vid).toBe(vc.vid);
  });
});

describe("cofre v2 — prova de trabalho (mineração)", () => {
  it("conta bits zero à frente do hash", () => {
    expect(bitsZero(new Uint8Array([0, 0, 0xff]))).toBe(16);
    expect(bitsZero(new Uint8Array([0x3f]))).toBe(2);
    expect(bitsZero(new Uint8Array([0xff]))).toBe(0);
    expect(bitsZero(new Uint8Array([0x01]))).toBe(7);
  });

  it("na dificuldade padrão a prova sai em poucos segundos e o servidor confere com um único hash", async () => {
    const t0 = Date.now();
    const prova = await minerar(H);
    expect(Date.now() - t0).toBeLessThan(20_000);
    expect(await provaValida(H, prova)).toBe(true);
    expect(DIFICULDADE_POW).toBe(18);
    expect(await provaValida(H, { ...prova, n: prova.n + 1 })).toBe(false);
  }, 30_000);

  it("minera uma prova válida, amarrada ao id e ao momento", async () => {
    const prova = await minerar(H, 8);
    expect(await provaValida(H, prova, Date.now(), 8)).toBe(true);
    // nonce adulterado não serve
    // (com 8 bits, 1 em 256 nonces vizinhos também vale por acaso: testa os vizinhos até achar um inválido, em vez de supor que n+1 falha)
    const invalidos: boolean[] = [];
    for (let k = 1; k <= 16; k++) invalidos.push(await provaValida(H, { ...prova, n: prova.n + k }, Date.now(), 8));
    expect(invalidos.filter((v) => !v).length).toBeGreaterThanOrEqual(15);
    // outro endereço não serve
    expect(await provaValida("b".repeat(64), prova, Date.now(), 8)).toBe(false);
    // balde de tempo velho não serve
    expect(await provaValida(H, prova, Date.now() + 3 * 300_000, 8)).toBe(false);
  });
});

describe("cofre v2 — senhas e servidor", () => {
  it("recusa senha curta ou previsível e compara em tempo constante", () => {
    expect(senhaFraca("curta")).not.toBeNull();
    expect(senhaFraca("aaaaaaaaaaaaaa")).not.toBeNull();
    expect(senhaFraca("1234567890ab")).not.toBeNull();
    expect(senhaFraca("cavalo bateria grampo correto")).toBeNull();
    expect(iguais("abc", "abc")).toBe(true);
    expect(iguais("abc", "abd")).toBe(false);
    expect(iguais("abc", "abcd")).toBe(false);
  });

  it("guarda só o hash da prova de posse, nunca a prova", async () => {
    expect(await sha256Hex(H)).not.toBe(H);
    expect(await sha256Hex(H)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("mantém a derivação v1 para ler e migrar cofres antigos", async () => {
    const a = await derivarChavesV1("Maximus", "frase longa e secreta", 1000);
    const b = await derivarChavesV1("  maximus ", "frase longa e secreta", 1000);
    expect(a.id).toBe(b.id);
    expect(a.id).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("cofre v2 — cifra em duas camadas (XChaCha20-Poly1305 + AES-256-GCM)", () => {
  const semente = new Uint8Array(32).map((_, i) => i + 1);

  it("padmé: nunca encolhe, tem piso e sobra pequena", () => {
    expect(padme(0)).toBe(256);
    expect(padme(200)).toBe(256);
    for (const n of [257, 1000, 4096, 50_000, 1_234_567, 2_900_000]) {
      const p = padme(n);
      expect(p).toBeGreaterThanOrEqual(n);
      expect(p / n).toBeLessThanOrEqual(1.13);
    }
  });

  it("vai e volta, com acentos, e cada cifra usa nonces novos", async () => {
    const vc = await chavesCofre(semente);
    const a = await cifrar(vc.chave, "olá ✓ cofre");
    const b = await cifrar(vc.chave, "olá ✓ cofre");
    expect(await decifrar(vc.chave, a.iv, a.carga)).toBe("olá ✓ cofre");
    expect(a.carga).not.toBe(b.carga);
    expect(a.iv).not.toBe(b.iv);
  });

  it("esconde o tamanho: textos de tamanhos parecidos geram o mesmo tamanho cifrado", async () => {
    const vc = await chavesCofre(semente);
    const x = await cifrar(vc.chave, "a".repeat(10));
    const y = await cifrar(vc.chave, "b".repeat(200));
    expect(x.carga.length).toBe(y.carga.length);
  });

  it("a camada externa (AES-GCM) e a interna (XChaCha20) detectam adulteração", async () => {
    const vc = await chavesCofre(semente);
    const { iv, carga } = await cifrar(vc.chave, "segredo");
    const bytes = Buffer.from(carga, "base64");
    bytes[bytes.length - 1] ^= 1;
    await expect(decifrar(vc.chave, iv, bytes.toString("base64"))).rejects.toThrow();
    // trocar só a chave interna também falha, mesmo com a externa correta
    const outra = { aes: vc.chave.aes, xc: new Uint8Array(32).fill(9) };
    await expect(decifrar(outra, iv, carga)).rejects.toThrow();
  });

  it("as duas chaves são independentes e saem da semente certa", async () => {
    const vc = await chavesCofre(semente);
    const aes = Buffer.from(vc.chaveCrua, "base64");
    expect(Buffer.from(vc.chave.xc).equals(aes)).toBe(false);
    const outra = await chavesCofre(new Uint8Array(32).fill(7));
    const { iv, carga } = await cifrar(vc.chave, "x");
    await expect(decifrar(outra.chave, iv, carga)).rejects.toThrow();
  });

  it("ainda abre um registro do formato anterior (AES-GCM simples)", async () => {
    const vc = await chavesCofre(semente);
    const ivB = crypto.getRandomValues(new Uint8Array(12));
    const c = await crypto.subtle.encrypt({ name: "AES-GCM", iv: ivB }, vc.chave.aes, new TextEncoder().encode("formato antigo"));
    expect(await decifrar(vc.chave, Buffer.from(ivB).toString("base64"), Buffer.from(c).toString("base64"))).toBe("formato antigo");
  });
});
