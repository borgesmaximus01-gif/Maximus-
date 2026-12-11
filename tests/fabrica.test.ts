import { afterEach, describe, expect, it, vi } from "vitest";
import { crc32, criarZip, lerZip } from "@/lib/fabrica/zip";
import { contarPalavras, escaparHtml, mdParaHtml, slug, limparCampo } from "@/lib/fabrica/texto";
import { ganchos, ideiasConteudo, ideiasProduto, nomes } from "@/lib/fabrica/ideias";
import { PALAVRAS_POR_S, avaliarRoteiro, estimarSegundos, legendasDoRoteiro, listaDeCenas, roteiroBase } from "@/lib/fabrica/roteiro";
import { ebookParaEpub, ebookParaHtml, ebookParaMarkdown, estatisticas, estruturaEbook, pendentes, type Ebook } from "@/lib/fabrica/ebook";
import { checklistLancamento, cursoParaMarkdown, estruturaCurso, minutosTotais, paginaDeVendas, totalDeAulas, type Curso } from "@/lib/fabrica/curso";
import { calendario30, checarHonestidade, copyAida, copyBab, copyPas, notaDeHonestidade, sequenciaEmails, type Oferta } from "@/lib/fabrica/marketing";
import { calcularFunil, degraus, objecoes, paraRetomar, pilhaDeValor, precoDeVitrine, resumoPipeline, retomada, type Lead } from "@/lib/fabrica/vendas";
import { lerProjeto, projetoDoArquivo, projetoParaArquivo, projetoVazio } from "@/lib/fabrica/projeto";
import { AGENTE_DA_TAREFA, TAREFAS, limparDados, mensagensDaFabrica } from "@/lib/fabrica/ia";

const E = { tema: "organização financeira", publico: "jovens adultos", rodada: 0 };

describe("zip e EPUB", () => {
  it("CRC32 confere com o valor conhecido", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
  });
  it("ida e volta: nomes em UTF-8, bytes iguais e CRC correto", () => {
    const arqs = [{ nome: "a/olá.txt", dados: new TextEncoder().encode("conteúdo") }, { nome: "vazio", dados: new Uint8Array() }, { nome: "bin", dados: Uint8Array.from({ length: 5000 }, (_, i) => i % 251) }];
    const lido = lerZip(criarZip(arqs));
    expect(lido.map((x) => x.nome)).toEqual(arqs.map((x) => x.nome));
    lido.forEach((x, i) => {
      expect(x.crcOk).toBe(true);
      expect(Array.from(x.dados)).toEqual(Array.from(arqs[i].dados));
    });
  });
  const livro: Ebook = { titulo: 'Guia & "Prático" <1>', subtitulo: "Sub", autor: "Autora", tema: "t", publico: "p", promessa: "", capitulos: [{ titulo: "Um <b>", resumo: "", texto: "## Parte\n\n- item **forte**\n- outro\n\nTexto com <script>alert(1)</script>." }, { titulo: "Dois", resumo: "", texto: "Olá" }] };
  it("EPUB: mimetype primeiro, pacote e capítulos presentes, nada de HTML solto", () => {
    const z = lerZip(ebookParaEpub(livro, { id: "urn:uuid:00000000-0000-4000-8000-000000000000", data: "2026-01-01T00:00:00Z" }));
    expect(z[0].nome).toBe("mimetype");
    expect(new TextDecoder().decode(z[0].dados)).toBe("application/epub+zip");
    expect(z.map((x) => x.nome)).toEqual(expect.arrayContaining(["META-INF/container.xml", "OEBPS/content.opf", "OEBPS/nav.xhtml", "OEBPS/cap1.xhtml", "OEBPS/cap2.xhtml"]));
    expect(z.every((x) => x.crcOk)).toBe(true);
    const cap1 = new TextDecoder().decode(z.find((x) => x.nome === "OEBPS/cap1.xhtml")!.dados);
    expect(cap1).not.toContain("<script>");
    expect(cap1).toContain("&lt;script&gt;");
    expect(cap1).toContain("<strong>forte</strong>");
    const opf = new TextDecoder().decode(z.find((x) => x.nome === "OEBPS/content.opf")!.dados);
    expect(opf).toContain("Guia &amp; &quot;Prático&quot; &lt;1&gt;");
  });
  it("HTML e Markdown do e-book escapam o conteúdo", () => {
    const h = ebookParaHtml(livro);
    expect(h).not.toContain("<script>alert");
    expect(h).toContain("&lt;script&gt;");
    expect(ebookParaMarkdown(livro)).toContain("## Sumário");
  });
});

describe("texto", () => {
  it("Markdown vira HTML sem deixar passar marcação", () => {
    expect(mdParaHtml("# T\n\n1. a\n2. b\n\n> q")).toBe("<h1>T</h1>\n<ol>\n<li>a</li>\n<li>b</li>\n</ol>\n<blockquote><p>q</p></blockquote>");
    expect(mdParaHtml('<img src=x onerror=alert(1)> **a**')).toBe("<p>&lt;img src=x onerror=alert(1)&gt; <strong>a</strong></p>");
    expect(mdParaHtml("# T", 1)).toBe("<h2>T</h2>");
  });
  it("utilidades", () => {
    expect(slug("Guia Prático: Ação!")).toBe("guia-pratico-acao");
    expect(slug("###")).toBe("maximus");
    expect(escaparHtml(`<a href="x">'&'</a>`)).toBe("&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;");
    expect(contarPalavras("  um dois   três ")).toBe(3);
    expect(limparCampo("a\u0000b‮c\r\nd", 10)).toBe("abc\nd");
  });
});

describe("ideias", () => {
  it("são repetíveis, mudam com a rodada e não repetem", () => {
    expect(ganchos(E)).toEqual(ganchos(E));
    expect(ganchos({ ...E, rodada: 1 })).not.toEqual(ganchos(E));
    const c = ideiasConteudo(E, 30);
    expect(c).toHaveLength(30);
    expect(new Set(c.map((x) => x.titulo)).size).toBe(30);
    expect(c.every((x) => x.titulo.length > 10 && !x.titulo.includes("undefined"))).toBe(true);
    expect(new Set(nomes(E, 8)).size).toBe(8);
    expect(ideiasProduto(E)).toHaveLength(6);
  });
  it("aguenta entrada vazia e estranha", () => {
    for (const tema of ["", "   ", "x", "ç".repeat(200), "<b>"]) {
      expect(ideiasConteudo({ tema, publico: "", rodada: 3 }, 30).length).toBeGreaterThan(10);
      expect(nomes({ tema, publico: "", rodada: 0 }).length).toBeGreaterThan(0);
    }
  });
});

describe("roteiro", () => {
  it("estima o tempo pelo número de palavras", () => {
    expect(estimarSegundos("")).toBe(0);
    expect(estimarSegundos("um dois três quatro cinco")).toBe(5 / PALAVRAS_POR_S);
    expect(estimarSegundos("Uma frase. Outra frase.")).toBeGreaterThan(estimarSegundos("Uma frase Outra frase"));
  });
  it("o roteiro base cabe no tempo pedido e termina com o pedido final", () => {
    for (const duracao of [15, 30, 60, 90, 180]) {
      const l = roteiroBase({ tema: "viver com menos", publico: "famílias", duracao, pontos: ["Anote tudo que gasta"], cta: "Salve este vídeo", tom: "direto" });
      const av = avaliarRoteiro(l, duracao, "reels");
      expect(l[0].split(" ").length).toBeLessThanOrEqual(16);
      expect(l[l.length - 1]).toBe("Salve este vídeo.");
      expect(l.join(" ")).toContain("Anote tudo que gasta");
      expect(av.segundos).toBeGreaterThan(0);
      if (duracao <= 90) expect(av.segundos).toBeLessThanOrEqual(duracao * 1.3);
    }
  });
  it("cenas e legendas são contíguas e crescentes", () => {
    const l = roteiroBase({ tema: "t", publico: "p", duracao: 60, pontos: [], cta: "", tom: "acolhedor" });
    const cenas = listaDeCenas(l);
    cenas.forEach((c, i) => {
      expect(c.fim).toBeGreaterThan(c.ini);
      if (i) expect(c.ini).toBeCloseTo(cenas[i - 1].fim, 0);
    });
    const leg = legendasDoRoteiro(l);
    leg.forEach((c, i) => {
      expect(c.fim).toBeGreaterThan(c.ini);
      expect(c.texto.length).toBeLessThanOrEqual(120);
      if (i) expect(c.ini).toBeGreaterThanOrEqual(leg[i - 1].ini);
    });
  });
  it("avalia: abertura longa, cumprimento e falta de pedido final", () => {
    const d = avaliarRoteiro(["Oi gente tudo bem com vocês hoje eu vim falar um pouco sobre um assunto muito importante para todos nós", "Mais uma linha qualquer", "E outra linha final sem nada"], 10, "reels").dicas.join(" ");
    expect(d).toMatch(/abertura/);
    expect(d).toMatch(/cumprimento/);
    expect(d).toMatch(/pedido claro/);
  });
});

describe("e-book", () => {
  it("monta introdução, miolo e conclusão no número pedido, com roteiro de escrita", () => {
    for (const n of [3, 5, 8, 12, 20, 1, 99]) {
      const c = estruturaEbook({ tema: "oratória", publico: "estudantes", capitulos: n });
      expect(c.length).toBe(Math.min(20, Math.max(3, n)));
      expect(c[0].titulo).toMatch(/^Introdução/);
      expect(c[c.length - 1].titulo).toMatch(/^Conclusão/);
      expect(c.every((x) => x.texto.includes("## Exercício"))).toBe(true);
    }
    const c = estruturaEbook({ tema: "x", publico: "y", capitulos: 5, titulos: ["Meu capítulo"] });
    expect(c[1].titulo).toBe("Meu capítulo");
  });
  it("estatísticas e pendências", () => {
    const caps = estruturaEbook({ tema: "x", publico: "y", capitulos: 4 });
    const e: Ebook = { titulo: "T", subtitulo: "", autor: "", tema: "x", publico: "y", promessa: "", capitulos: caps };
    expect(pendentes(e)).toBe(4);
    e.capitulos[1] = { ...e.capitulos[1], texto: "palavra ".repeat(500) };
    expect(pendentes(e)).toBe(3);
    expect(estatisticas(e).paginas).toBeGreaterThanOrEqual(2);
  });
});

describe("curso", () => {
  const mods = estruturaCurso({ tema: "fotografia", publico: "iniciantes", resultado: "tirar fotos nítidas", modulos: 5, aulasPorModulo: 4 });
  const c: Curso = { nome: "Fotografia na prática", tema: "fotografia", publico: "iniciantes", resultado: "Tire fotos nítidas com qualquer câmera", autor: "Ana", preco: 197, garantiaDias: 7, modulos: mods };
  it("estrutura com projeto final e totais", () => {
    expect(mods).toHaveLength(5);
    expect(mods[4].titulo).toMatch(/Projeto final/);
    expect(mods.every((m) => m.aulas.length === 4 && m.revisao.length === 3)).toBe(true);
    expect(totalDeAulas(c)).toBe(20);
    expect(minutosTotais(c)).toBeGreaterThan(100);
    expect(estruturaCurso({ tema: "t", publico: "p", resultado: "", modulos: 99, aulasPorModulo: 99 })).toHaveLength(10);
    expect(estruturaCurso({ tema: "t", publico: "p", resultado: "", modulos: 0, aulasPorModulo: 0 })[0].aulas).toHaveLength(2);
  });
  it("a página de vendas não promete resultado, cita o reembolso e passa na própria checagem de honestidade", () => {
    const p = paginaDeVendas(c);
    expect(p).toMatch(/reembolso em até 7 dias/);
    expect(p).toMatch(/não promete ganhos/);
    expect(checarHonestidade(p).filter((a) => a.nivel === "grave")).toEqual([]);
    expect(cursoParaMarkdown(c)).toContain("Entrega do módulo");
  });
  it("checklist de lançamento em ordem", () => {
    const l = checklistLancamento();
    expect(l.map((x) => x.dias)).toEqual([...l.map((x) => x.dias)].sort((a, b) => a - b));
  });
});

describe("marketing", () => {
  const o: Oferta = { produto: "Curso de fotografia", publico: "iniciantes", dor: "fotos tremidas", beneficio: "fotos nítidas", oferta: "Inscrições abertas", cta: "Veja no link", marca: "Foco" };
  it("calendário de 30 dias, com os quatro pilares e venda mais forte no fim", () => {
    const c = calendario30(o);
    expect(c).toHaveLength(30);
    expect(new Set(c.map((d) => d.pilar))).toEqual(new Set(["educar", "conectar", "provar", "vender"]));
    const vendas = (s: number) => c.filter((d) => d.semana === s && d.pilar === "vender").length;
    expect(vendas(4)).toBeGreaterThan(vendas(1));
    expect(calendario30(o)).toEqual(c);
    expect(new Set(c.map((d) => d.semana))).toEqual(new Set([1, 2, 3, 4])); // os dias 29 e 30 ficam na quarta semana
    expect(c.every((d) => d.tema && !d.tema.includes("undefined"))).toBe(true);
  });
  it("textos e e-mails saem sem lacunas quebradas", () => {
    for (const t of [copyAida(o), copyPas(o), copyBab(o), copyAida({ ...o, dor: "", beneficio: "" })]) {
      expect(t).not.toMatch(/undefined|\[object/);
      expect(t.length).toBeGreaterThan(80);
    }
    const em = sequenciaEmails(o);
    expect(em).toHaveLength(5);
    expect(em.map((e) => e.dia)).toEqual([0, 2, 4, 6, 8]);
  });
  it("a checagem acha promessas enganosas e deixa o texto honesto passar", () => {
    const ruim = [
      "Resultado garantido em 7 dias!",
      "Ganhe R$ 5.000 em 30 dias sem esforço",
      "Renda extra fácil para você",
      "Emagreça 10 kg sem dieta nem exercício",
      "Últimas vagas, corra!",
      "98% dos alunos aprovam",
      "O melhor curso do Brasil",
      "Garanto que você vai lucrar",
      "Mais de 10.000 alunos felizes",
    ];
    for (const t of ruim) expect(checarHonestidade(t).length, t).toBeGreaterThan(0);
    const bom = "Aprenda a organizar seu orçamento em 4 módulos. Se não gostar, peça o reembolso em até 7 dias. Garantia de 7 dias, conforme o Código de Defesa do Consumidor.";
    expect(checarHonestidade(bom)).toEqual([]);
    expect(notaDeHonestidade([])).toBe(100);
    expect(notaDeHonestidade(checarHonestidade(ruim.join(" ")))).toBe(0);
  });
});

describe("vendas", () => {
  const base = { meta: 5000, preco: 100, taxa: 10, custoPorVenda: 5, conversaoPagina: 20, conversaoVenda: 5, cpc: 1 };
  it("funil: conta de trás para frente", () => {
    const r = calcularFunil(base);
    expect(r).toMatchObject({ ok: true, vendas: 50, contatos: 1000, visitantes: 5000, investimento: 5000, receita: 5000 });
    expect(r.lucroPorVenda).toBe(85);
    expect(r.lucro).toBe(-750);
    expect(r.cac).toBe(100);
    expect(r.roi).toBe(-15);
    expect(r.vendasParaEquilibrio).toBe(59);
    expect(calcularFunil({ ...base, cpc: 0 })).toMatchObject({ investimento: 0, lucro: 4250, roi: null });
  });
  it("funil: entradas inválidas não dão NaN nem divisão por zero", () => {
    for (const x of [{ preco: 0 }, { meta: 0 }, { conversaoVenda: 0 }, { conversaoPagina: NaN }, { preco: -5 }]) {
      const r = calcularFunil({ ...base, ...x });
      expect(r.ok).toBe(false);
      expect(r.erro).toBeTruthy();
    }
    const r = calcularFunil({ ...base, taxa: 500, custoPorVenda: -9, cpc: NaN });
    expect(Object.values(r).every((v) => v === null || typeof v !== "number" || Number.isFinite(v))).toBe(true);
  });
  it("preços de vitrine, degraus e pilha de valor", () => {
    expect(precoDeVitrine(50)).toBe(47);
    expect(precoDeVitrine(100)).toBe(97);
    expect(precoDeVitrine(200)).toBe(197);
    expect(precoDeVitrine(5)).toBe(5);
    expect(precoDeVitrine(0)).toBe(0);
    const d = degraus(97);
    expect(d.map((x) => x.nome)).toEqual(["Essencial", "Completo", "Acompanhado"]);
    expect(d[0].preco).toBeLessThan(d[1].preco);
    expect(d[1].preco).toBeLessThan(d[2].preco);
    expect(degraus(0)).toEqual([]);
    const p = pilhaDeValor([{ nome: "Curso", valor: 300 }, { nome: "Modelos", valor: 100 }, { nome: "", valor: 50 }], 197);
    expect(p).toMatchObject({ total: 400, economia: 203, percentual: 51 });
  });
  it("conversa, objeções e retomada", () => {
    expect(objecoes("curso")).toHaveLength(8);
    expect(retomada("curso", "Ana").map((m) => m.dias)).toEqual([1, 3, 7, 14]);
    for (const t of [...objecoes("x").map((o) => o.resposta), ...retomada("x", "").map((m) => m.mensagem)]) expect(checarHonestidade(t).filter((a) => a.nivel === "grave")).toEqual([]);
  });
  it("pipeline: previsão ponderada, taxa de fechamento e quem retomar", () => {
    const L = (id: string, etapa: Lead["etapa"], valor: number, proximo = ""): Lead => ({ id, nome: id, contato: "", etapa, valor, proximo, nota: "" });
    const leads = [L("a", "novo", 100), L("b", "contato", 200, "2026-01-02"), L("c", "proposta", 1000, "2026-01-05"), L("d", "fechado", 500), L("e", "perdido", 300), L("f", "proposta", 100, "2026-02-01")];
    const r = resumoPipeline(leads);
    expect(r.previsao).toBeCloseTo(100 * 0.05 + 200 * 0.15 + 1100 * 0.4, 5);
    expect(r.ganho).toBe(500);
    expect(r.taxaFechamento).toBe(50);
    expect(paraRetomar(leads, "2026-01-10").map((l) => l.id)).toEqual(["b", "c", "a"]);
    expect(resumoPipeline([]).taxaFechamento).toBeNull();
  });
});

describe("projeto salvo", () => {
  it("projeto vazio tem todas as seções e valores padrão", () => {
    const p = projetoVazio();
    expect(p.roteiro).toMatchObject({ plataforma: "reels", duracao: 60 });
    expect(p.vendas.leads).toEqual([]);
    expect(p.ebook.numero).toBe(8);
  });
  it("lixo e valores fora do limite voltam para o padrão, campo a campo", () => {
    const p = lerProjeto({ roteiro: { duracao: 99999, plataforma: "x", tom: 5, tema: "ok" }, vendas: { leads: [{ id: "1", nome: "A", etapa: "nada", valor: -3, proximo: "ontem" }, 7], meta: "muito" }, extra: 1 });
    expect(p.roteiro).toMatchObject({ duracao: 60, plataforma: "reels", tom: "direto" });
    expect(p.vendas.meta).toBe(5000);
    expect(p.vendas.leads).toEqual([]); // um item inválido derruba a lista inteira, e a lista volta vazia
    for (const x of [null, 5, "texto", [], undefined]) expect(lerProjeto(x)).toEqual(projetoVazio());
    expect((p as Record<string, unknown>).extra).toBeUndefined();
  });
  it("arquivo de projeto: ida e volta; recusa outro formato e arquivo grande", () => {
    const p = projetoVazio();
    p.ideias.tema = "tema";
    expect(projetoDoArquivo(projetoParaArquivo(p))?.ideias.tema).toBe("tema");
    expect(projetoDoArquivo('{"app":"outro","versao":1,"projeto":{}}')).toBeNull();
    expect(projetoDoArquivo("não é json")).toBeNull();
    expect(projetoDoArquivo(" ".repeat(900_001))).toBeNull();
  });
});

describe("pedidos à IA", () => {
  it("todas as tarefas têm agente do Império e prompt sem lacunas", () => {
    for (const t of TAREFAS) {
      const m = mensagensDaFabrica(t, limparDados({ tema: "x", texto: "y", capitulo: "c", mensagem: "m", produto: "p" }));
      expect(AGENTE_DA_TAREFA[t]).toBeTruthy();
      expect(m[0].content).toMatch(/Seja honesto/);
      expect(m[1].content).not.toMatch(/undefined|\[object/);
    }
  });
  it("limpa os dados: só chaves simples, só texto, com tamanho máximo", () => {
    const d = limparDados({ tema: "a".repeat(999), texto: "b".repeat(9999), "Chave Ruim": "x", n: 5, ok: "c\u0000d" });
    expect(d.tema).toHaveLength(400);
    expect(d.texto).toHaveLength(6000);
    expect(d["Chave Ruim"]).toBeUndefined();
    expect(d.n).toBeUndefined();
    expect(d.ok).toBe("cd");
  });
});

describe("rota /api/fabrica", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  let n = 0;
  async function chama(corpo: unknown, h: Record<string, string> = {}) {
    vi.resetModules();
    vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
    vi.stubEnv("AI_GATEWAY_API_KEY", "");
    const rota = (await import("@/app/api/fabrica/route")) as { POST: (r: Request) => Promise<Response> };
    return rota.POST(new Request("http://localhost/api/fabrica", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": `10.9.0.${++n}`, ...h }, body: JSON.stringify(corpo) }));
  }
  it("sem IA configurada: 503 com explicação", async () => {
    const r = await chama({ tarefa: "ideias", dados: { tema: "x" } });
    expect(r.status).toBe(503);
    expect(String((await r.json()).error)).toMatch(/Conselho de IAs/);
  });
  it("recusa tarefa desconhecida, campos extras e valores que não são texto", async () => {
    expect((await chama({ tarefa: "apagar", dados: {} })).status).toBe(400);
    expect((await chama({ tarefa: "ideias", dados: {}, extra: 1 })).status).toBe(400);
    expect((await chama({ tarefa: "ideias", dados: { tema: 5 } })).status).toBe(400);
    expect((await chama({ tarefa: "ideias", dados: Object.fromEntries(Array.from({ length: 15 }, (_, i) => [`k${String.fromCharCode(97 + i)}`, "x"])) })).status).toBe(400);
  });
  it("com a chave do usuário: manda o pedido ao provedor certo e devolve só o texto", async () => {
    const chamadas: { url: string; auth: string; corpo: { messages: { content: string }[]; max_tokens: number } }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      chamadas.push({ url, auth: String((init.headers as Record<string, string>).Authorization), corpo: JSON.parse(String(init.body)) });
      return new Response(JSON.stringify({ choices: [{ message: { content: "- Ideia 1\n- Ideia 2" } }] }), { status: 200 });
    });
    const { cabecalhosIA } = await import("@/lib/conselho");
    const m = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
    const { salvarCerebro } = await import("@/lib/cerebroia");
    salvarCerebro({ provedor: "openrouter", modelo: "nvidia/nemotron-3-ultra-550b-a55b:free", chave: "sk-or-v1-chave-da-fabrica" });
    const r = await chama({ tarefa: "ideias", dados: { tema: "pães", publico: "caseiros" } }, cabecalhosIA());
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ texto: "- Ideia 1\n- Ideia 2" });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].url).toContain("openrouter.ai");
    expect(chamadas[0].auth).toBe("Bearer sk-or-v1-chave-da-fabrica");
    expect(chamadas[0].corpo.messages[1].content).toContain("pães");
    expect(JSON.stringify(await (await chama({ tarefa: "ideias", dados: { tema: "x" } }, cabecalhosIA())).text())).not.toContain("sk-or-v1-chave-da-fabrica");
  });
  it("GET e outros métodos são recusados", async () => {
    const rota = (await import("@/app/api/fabrica/route")) as { GET: () => Response };
    expect(rota.GET().status).toBe(405);
  });
});

describe("integração com o resto do app", () => {
  it("wipe() apaga o projeto da Fábrica", async () => {
    const m = new Map<string, string>([["maximus.fabrica.v1", "{}"]]);
    vi.stubGlobal("localStorage", { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) });
    const { wipe } = await import("@/lib/store");
    wipe();
    expect(m.has("maximus.fabrica.v1")).toBe(false);
    vi.unstubAllGlobals();
  });
  it("comando 'abre a fábrica' abre a aba", async () => {
    const { interpret } = await import("@/lib/commands");
    const agora = new Date(2026, 11, 10, 9, 0);
    expect(interpret("abre a fábrica", agora)?.action).toEqual({ kind: "openTab", tab: "fabrica" });
    expect(interpret("abrir marketing", agora)?.action).toEqual({ kind: "openTab", tab: "fabrica" });
  });
});
