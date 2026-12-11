import { describe, expect, it } from "vitest";
import { FONTES, lerFeed } from "@/lib/noticias";

describe("leitor de feeds de notícias", () => {
  it("lê RSS 2.0 com CDATA e entidades, e devolve texto puro", () => {
    const xml = `<rss><channel><item><title><![CDATA[Papa fala sobre <b>paz</b> &amp; diálogo]]></title><link>https://exemplo.org/a</link><pubDate>Tue, 10 Dec 2026 10:00:00 GMT</pubDate><description>&lt;p&gt;Resumo&lt;/p&gt; curto</description></item></channel></rss>`;
    const [m] = lerFeed(xml, "Teste");
    expect(m.titulo).toBe("Papa fala sobre paz & diálogo");
    expect(m.link).toBe("https://exemplo.org/a");
    expect(m.data).toBe("2026-12-10T10:00:00.000Z");
    expect(m.resumo).not.toContain("<");
  });
  it("lê Atom com link em atributo", () => {
    const xml = `<feed><entry><title>Manchete</title><link href="https://exemplo.org/b"/><updated>2026-12-10T08:00:00Z</updated></entry></feed>`;
    expect(lerFeed(xml, "T")[0].link).toBe("https://exemplo.org/b");
  });
  it("descarta links perigosos e itens sem título", () => {
    const xml = `<rss><item><title>X</title><link>javascript:alert(1)</link></item><item><title></title><link>https://a.org</link></item><item><title>Ok</title><link>https://a.org/ok</link></item></rss>`;
    const l = lerFeed(xml, "T");
    expect(l).toHaveLength(1);
    expect(l[0].titulo).toBe("Ok");
  });
  it("tem fontes fixas, só https, com linhas editoriais diferentes", () => {
    expect(FONTES.length).toBeGreaterThanOrEqual(4);
    for (const f of FONTES) expect(f.url.startsWith("https://")).toBe(true);
    expect(FONTES.some((f) => /católica/.test(f.linha))).toBe(true);
  });
});
