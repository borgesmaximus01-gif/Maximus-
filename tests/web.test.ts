import http from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { expandirV6, ipPublico, validarUrl } from "@/lib/web/rede";
import { decodificar, extrairHtml } from "@/lib/web/extrair";
import { ErroLeitor, lerPagina } from "@/lib/web/leitor";
import { mapearWikipedia, paginaWiki, wikiUrl } from "@/lib/web/busca";

describe("rede: só a internet pública passa", () => {
  it.each([
    "127.0.0.1", "127.1.2.3", "10.0.0.1", "10.255.255.255", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "255.255.255.255", "198.18.0.1", "192.0.2.1",
    "::1", "::", "fe80::1", "fc00::1", "fd12:3456::1", "ff02::1", "::ffff:127.0.0.1", "::ffff:10.0.0.1", "::ffff:a9fe:a9fe", "64:ff9b::7f00:1", "2002:7f00:1::1", "2001:db8::1", "2001::1", "fec0::1",
  ])("bloqueia %s", (ip) => {
    expect(ipPublico(ip)).toBe(false);
  });
  it.each(["8.8.8.8", "1.1.1.1", "93.184.216.34", "172.32.0.1", "172.15.255.255", "100.63.255.255", "100.128.0.1", "2606:4700:4700::1111", "2001:4860:4860::8888", "::ffff:8.8.8.8"])("aceita %s", (ip) => {
    expect(ipPublico(ip)).toBe(true);
  });
  it("lixo não é IP público", () => {
    for (const x of ["", "abc", "1.2.3", "1.2.3.4.5", "999.1.1.1", "::g", "1::2::3"]) expect(ipPublico(x)).toBe(false);
    expect(expandirV6("1::2::3")).toBeNull();
    expect(expandirV6("::ffff:1.2.3.4")).toEqual([0, 0, 0, 0, 0, 0xffff, 0x0102, 0x0304]);
  });
});

describe("validarUrl", () => {
  const erro = (u: string) => "erro" in validarUrl(u);
  it("recusa o que não é internet pública", () => {
    for (const u of [
      "file:///etc/passwd", "ftp://exemplo.org/x", "javascript:alert(1)", "data:text/html,oi", "gopher://exemplo.org",
      "http://localhost/", "http://localhost./", "http://127.0.0.1/", "http://127.1/", "http://2130706433/", "http://0x7f.0.0.1/", "http://0177.0.0.1/", "http://[::1]/", "http://[::ffff:7f00:1]/",
      "http://169.254.169.254/latest/meta-data/", "http://10.0.0.5/", "http://192.168.0.1:80/", "http://servidor/", "http://intranet.local/", "http://app.internal/", "http://x.localhost/",
      "http://usuario:senha@exemplo.org/", "https://exemplo.org:8443/", "http://exemplo.org:22/", "https://", "", "x".repeat(2100),
    ]) {
      expect(erro(u), u.slice(0, 50)).toBe(true);
    }
  });
  it("aceita endereços públicos comuns", () => {
    for (const u of ["https://pt.wikipedia.org/wiki/Brasil", "http://exemplo.org/a?b=c#d", "https://exemplo.org:443/", "https://8.8.8.8/", "https://[2606:4700:4700::1111]/"]) {
      expect(erro(u), u).toBe(false);
    }
  });
});

describe("extração de texto", () => {
  const html = `<!doctype html><html><head><title>Olá &amp; mundo</title><style>p{color:red}</style><script>alert("x")</script></head>
  <body><nav>Menu secreto</nav><h1>Título</h1><p>Primeira <b>frase</b> com &eacute; &#233; &#x41; e &nbsp;espaço.</p>
  <!-- comentário <p>oculto</p> --><script>document.write("<p>injetado</p>")</script>
  <p>Veja <a href="/sobre">a página sobre</a> e <a href="javascript:alert(1)">mau link</a> e <a href="https://outro.org/x#y">link externo</a>.</p>
  <footer>Rodapé</footer><textarea>não</textarea></body></html>`;
  it("tira script, estilo, navegação e comentários; decodifica entidades", () => {
    const r = extrairHtml(html, "https://exemplo.org/pagina");
    expect(r.titulo).toBe("Olá & mundo");
    expect(r.texto).toContain("Título");
    expect(r.texto).toContain("Primeira frase com é é A e espaço.");
    for (const ruim of ["alert", "Menu secreto", "oculto", "injetado", "Rodapé", "color:red", "não"]) expect(r.texto).not.toContain(ruim);
    expect(r.links).toEqual([
      { url: "https://exemplo.org/sobre", texto: "a página sobre" },
      { url: "https://outro.org/x", texto: "link externo" },
    ]);
  });
  it("não trava com HTML malicioso (milhares de tags abertas e sem fechar)", () => {
    const t0 = Date.now();
    const sujo = "<script>".repeat(40_000) + "<style>".repeat(40_000) + "<a href=x>".repeat(20_000) + "<".repeat(50_000);
    const r = extrairHtml(sujo, "https://exemplo.org/");
    expect(Date.now() - t0).toBeLessThan(2000);
    expect(typeof r.texto).toBe("string");
  });
  it("entidades numéricas inválidas viram espaço e caracteres de controle somem", () => {
    expect(decodificar("&#0; &#1114112; &#xD800; ok")).toBe("      ok");
    const r = extrairHtml("<p>a\u0000b‮c</p>", "https://x.org/");
    expect(r.texto).toBe("abc");
  });
});

describe("Wikipédia: mapeamento da busca", () => {
  it("monta URL com o texto codificado e host fixo", () => {
    const u = new URL(wikiUrl("pt", "a&b=c#x ../"));
    expect(u.host).toBe("pt.wikipedia.org");
    expect(u.searchParams.get("srsearch")).toBe("a&b=c#x ../");
    expect([...u.searchParams.keys()].sort()).toEqual(["action", "format", "list", "srlimit", "srprop", "srsearch", "utf8"]);
  });
  it("devolve só texto e links da própria Wikipédia", () => {
    const r = mapearWikipedia({ query: { search: [{ title: "São Paulo", snippet: 'A <span class="searchmatch">cidade</span> &amp; <script>x</script>' }, { title: 5 }] } }, "pt");
    expect(r).toEqual([{ titulo: "São Paulo", trecho: "A cidade & x", url: "https://pt.wikipedia.org/wiki/S%C3%A3o_Paulo" }]);
    expect(paginaWiki("en", "A/B ?")).toBe("https://en.wikipedia.org/wiki/A%2FB_%3F");
    expect(mapearWikipedia(null, "pt")).toEqual([]);
  });
});

describe("leitor: fala com um servidor de verdade, e o SSRF não passa", () => {
  let srv: http.Server;
  let porta = 0;
  const hits: string[] = [];
  beforeAll(async () => {
    srv = http.createServer((req, res) => {
      hits.push(req.url ?? "");
      const u = req.url ?? "";
      if (u === "/ok") return void res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end("<title>Teste</title><p>Texto da página de teste com mais de quarenta caracteres, ok.</p><a href='/b'>segunda página</a>");
      if (u === "/latin1") return void res.writeHead(200, { "Content-Type": "text/html; charset=iso-8859-1" }).end(Buffer.from("<p>Ação e emoção: texto suficientemente longo para passar no filtro mínimo.</p>", "latin1"));
      if (u === "/redir") return void res.writeHead(302, { Location: "/ok" }).end();
      if (u === "/loop") return void res.writeHead(302, { Location: "/loop" }).end();
      if (u === "/interno") return void res.writeHead(302, { Location: "http://169.254.169.254/latest/meta-data/" }).end();
      if (u === "/binario") return void res.writeHead(200, { "Content-Type": "application/octet-stream" }).end(Buffer.alloc(100));
      if (u === "/gzip") return void res.writeHead(200, { "Content-Type": "text/html", "Content-Encoding": "gzip" }).end("x");
      if (u === "/grande") return void res.writeHead(200, { "Content-Type": "text/html" }).end("a".repeat(500_000));
      if (u === "/404") return void res.writeHead(404, { "Content-Type": "text/html" }).end("nada");
      if (u === "/lento") return; // nunca responde
      res.writeHead(200, { "Content-Type": "text/plain" }).end("texto simples de teste, longo o bastante para valer a leitura.");
    });
    await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
    porta = (srv.address() as AddressInfo).port;
  });
  afterAll(() => srv.close());

  // O teste aponta "site.exemplo.org" ao servidor local e libera endereço privado e a porta de teste SÓ aqui.
  const aberto = () => ({ resolver: async () => [{ address: "127.0.0.1", family: 4 as const }], permitirPrivado: true, portasExtras: [porta] });
  const url = (p: string) => `http://site.exemplo.org:${porta}${p}`;

  it("lê HTML, devolve só texto, título e links", async () => {
    const r = await lerPagina(url("/ok"), aberto());
    expect(r.titulo).toBe("Teste");
    expect(r.texto).toContain("Texto da página de teste");
    expect(r.links[0].texto).toBe("segunda página");
    expect(r.links[0].url).toBe(`http://site.exemplo.org:${porta}/b`);
  });
  it("decodifica charset do cabeçalho (latin1)", async () => {
    expect((await lerPagina(url("/latin1"), aberto())).texto).toContain("Ação e emoção");
  });
  it("segue redirecionamento e limita laços", async () => {
    expect((await lerPagina(url("/redir"), aberto())).titulo).toBe("Teste");
    await expect(lerPagina(url("/loop"), aberto())).rejects.toThrow(/Redirecionamentos demais/);
  });
  it("revalida o destino do redirecionamento: nada de pular para metadados de nuvem", async () => {
    await expect(lerPagina(url("/interno"), { ...aberto(), permitirPrivado: false, resolver: async () => [{ address: "93.184.216.34", family: 4 as const }] })).rejects.toBeInstanceOf(ErroLeitor);
    // com o bloqueio ligado (padrão), nem a primeira conexão ao "site" local passa
    hits.length = 0;
    await expect(lerPagina(url("/interno"), { resolver: async () => [{ address: "127.0.0.1", family: 4 as const }], portasExtras: [porta] })).rejects.toBeInstanceOf(ErroLeitor);
    expect(hits).toHaveLength(0);
    // destino interno do redirecionamento (validarUrl barra antes de qualquer conexão)
    await expect(lerPagina(url("/interno"), aberto())).rejects.toMatchObject({ status: 400 });
  });
  it("recusa binário, resposta comprimida, página grande, erro HTTP e demora", async () => {
    await expect(lerPagina(url("/binario"), aberto())).rejects.toThrow(/página de texto/);
    await expect(lerPagina(url("/gzip"), aberto())).rejects.toThrow(/comprimida/);
    await expect(lerPagina(url("/grande"), { ...aberto(), maxBytes: 100_000 })).rejects.toThrow(/grande demais/);
    await expect(lerPagina(url("/404"), aberto())).rejects.toThrow(/404/);
    await expect(lerPagina(url("/lento"), { ...aberto(), tempoMs: 400 })).rejects.toThrow();
  });
  it("texto simples também é aceito", async () => {
    expect((await lerPagina(url("/qualquer.txt"), aberto())).texto).toContain("texto simples");
  });

  it("bloqueia nome público que resolve para endereço privado (rebinding)", async () => {
    hits.length = 0;
    const hostil = { portasExtras: [porta], resolver: async () => [{ address: "93.184.216.34", family: 4 as const }, { address: "127.0.0.1", family: 4 as const }] };
    await expect(lerPagina(url("/ok"), hostil)).rejects.toBeInstanceOf(ErroLeitor);
    const so = { portasExtras: [porta], resolver: async () => [{ address: "10.0.0.7", family: 4 as const }] };
    await expect(lerPagina(url("/ok"), so)).rejects.toBeInstanceOf(ErroLeitor);
    expect(hits).toHaveLength(0);
  });

  it("recusa endereços numéricos e nomes internos sem nem consultar DNS", async () => {
    let consultas = 0;
    const r = async () => {
      consultas++;
      return [{ address: "127.0.0.1", family: 4 as const }];
    };
    for (const u of ["http://127.0.0.1/ok", "http://localhost/ok", "http://[::1]/ok", "http://169.254.169.254/", "http://meuservidor/ok"]) {
      await expect(lerPagina(u, { resolver: r })).rejects.toMatchObject({ status: 400 });
    }
    expect(consultas).toBe(0);
  });
});
