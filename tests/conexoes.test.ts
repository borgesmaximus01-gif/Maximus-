import { describe, expect, it } from "vitest";
import { PedidoCofre, chavesDeSalvas, cifrar, decifrar, derivarChaves, iguais, senhaFraca, sha256Hex } from "@/lib/cofre";
import { imagemSegura, validarConexoes } from "@/lib/conexoes";
import { lerFaixa, urlLoginSpotify } from "@/lib/spotify";
import { lerRetornoGoogle, lerVideo, urlLoginGoogle, urlPlayer } from "@/lib/google";

const H = "a".repeat(64);

describe("cofre cifrado", () => {
  it("valida o pedido com lista fechada de campos", () => {
    expect(PedidoCofre.safeParse({ op: "ler", id: H, auth: H }).success).toBe(true);
    expect(PedidoCofre.safeParse({ op: "ler", id: "../x", auth: H }).success).toBe(false);
    expect(PedidoCofre.safeParse({ op: "ler", id: H, auth: H, extra: 1 }).success).toBe(false);
    expect(PedidoCofre.safeParse({ op: "apagar", id: H, auth: H }).success).toBe(false);
    expect(PedidoCofre.safeParse({ op: "gravar", id: H, auth: H, iv: "AAAAAAAAAAAAAAAA", dados: "QUJD", versaoAnterior: 0 }).success).toBe(true);
    expect(PedidoCofre.safeParse({ op: "gravar", id: H, auth: H, iv: "AAAAAAAAAAAAAAAA", dados: "<script>", versaoAnterior: 0 }).success).toBe(false);
  });

  it("deriva id, prova e chave da senha; cifra e decifra; senha errada não abre", async () => {
    const a = await derivarChaves("Maximus", "frase longa e secreta", 1000);
    const b = await derivarChaves("  maximus ", "frase longa e secreta", 1000);
    const c = await derivarChaves("maximus", "outra frase secreta!", 1000);
    expect(a.id).toMatch(/^[0-9a-f]{64}$/);
    expect(a.id).toBe(b.id);
    expect(a.auth).toBe(b.auth);
    expect(a.id).not.toBe(c.id);
    expect(a.id).not.toBe(a.auth);
    const { iv, dados } = await cifrar(a.chave, "backup com acentuação ✓");
    expect(await decifrar(b.chave, iv, dados)).toBe("backup com acentuação ✓");
    await expect(decifrar(c.chave, iv, dados)).rejects.toThrow();
    const salvas = await chavesDeSalvas({ id: a.id, auth: a.auth, chaveCrua: a.chaveCrua });
    expect(await decifrar(salvas.chave, iv, dados)).toBe("backup com acentuação ✓");
    // o servidor guarda só o hash da prova, nunca a prova
    expect(await sha256Hex(a.auth)).not.toBe(a.auth);
  });

  it("recusa senha curta ou previsível e compara em tempo constante", () => {
    expect(senhaFraca("curta")).not.toBeNull();
    expect(senhaFraca("aaaaaaaaaaaaaa")).not.toBeNull();
    expect(senhaFraca("1234567890ab")).not.toBeNull();
    expect(senhaFraca("cavalo bateria grampo correto")).toBeNull();
    expect(iguais("abc", "abc")).toBe(true);
    expect(iguais("abc", "abd")).toBe(false);
    expect(iguais("abc", "abcd")).toBe(false);
  });
});

describe("conexões", () => {
  it("só aceita imagem https de host conhecido", () => {
    expect(imagemSegura("https://i.scdn.co/image/abc", ["scdn.co"])).toBe("https://i.scdn.co/image/abc");
    expect(imagemSegura("http://i.scdn.co/image/abc", ["scdn.co"])).toBeUndefined();
    expect(imagemSegura("https://scdn.co.evil.com/x", ["scdn.co"])).toBeUndefined();
    expect(imagemSegura("javascript:alert(1)", ["scdn.co"])).toBeUndefined();
    expect(imagemSegura(42, ["scdn.co"])).toBeUndefined();
  });

  it("valida o que fica guardado no aparelho", () => {
    expect(validarConexoes({ pc: { token: "abcdefghijklmnop", porta: 47800 } })).toBe(true);
    expect(validarConexoes({ pc: { token: "curto", porta: 47800 } })).toBe(false);
    expect(validarConexoes({ pc: { token: "abc def ghi jkl mno", porta: 47800 } })).toBe(false);
    expect(validarConexoes({ desconhecido: true })).toBe(false);
  });

  it("Spotify: login com PKCE S256 e faixas validadas", () => {
    const u = new URL(urlLoginSpotify("cliente123", "desafio", "spotify.abc", "https://exemplo.dev/conectar"));
    expect(u.origin).toBe("https://accounts.spotify.com");
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("state")).toBe("spotify.abc");
    expect(u.searchParams.get("redirect_uri")).toBe("https://exemplo.dev/conectar");
    expect(lerFaixa({ uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC", name: "Música", artists: [{ name: "A" }, { name: "B" }], album: { images: [{ url: "https://i.scdn.co/image/x" }] } })).toEqual({ uri: "spotify:track:4uLU6hMCjMI75M1A2tKUQC", nome: "Música", artistas: "A, B", capa: "https://i.scdn.co/image/x" });
    expect(lerFaixa({ uri: "javascript:alert(1)", name: "x" })).toBeNull();
    expect(lerFaixa(null)).toBeNull();
  });

  it("YouTube: token pelo fragmento, vídeos validados e player sem cookies", () => {
    const u = new URL(urlLoginGoogle("id.apps.googleusercontent.com", "google.abc", "https://exemplo.dev/conectar"));
    expect(u.searchParams.get("response_type")).toBe("token");
    expect(u.searchParams.get("scope")).toBe("https://www.googleapis.com/auth/youtube.readonly");
    const r = lerRetornoGoogle("#access_token=ya29.abcdefgh&expires_in=3599&state=google.abc");
    expect(r).toMatchObject({ access: "ya29.abcdefgh", estado: "google.abc" });
    expect(lerRetornoGoogle("#access_token=<script>&expires_in=10")).toBeNull();
    expect(lerRetornoGoogle("#expires_in=10")).toBeNull();
    expect(lerVideo({ id: { videoId: "dQw4w9WgXcQ" }, snippet: { title: "T", channelTitle: "C", thumbnails: { medium: { url: "https://i.ytimg.com/vi/x/mq.jpg" } } } })).toEqual({ id: "dQw4w9WgXcQ", titulo: "T", canal: "C", miniatura: "https://i.ytimg.com/vi/x/mq.jpg" });
    expect(lerVideo({ id: "curto" })).toBeNull();
    expect(urlPlayer("dQw4w9WgXcQ")).toMatch(/^https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ\?/);
    expect(urlPlayer("x\"onload=")).toBe("about:blank");
  });
});
