import { describe, expect, it } from "vitest";
import { imagemSegura, validarConexoes } from "@/lib/conexoes";
import { lerFaixa, urlLoginSpotify } from "@/lib/spotify";
import { lerRetornoGoogle, lerVideo, urlLoginGoogle, urlPlayer } from "@/lib/google";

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
