import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { avaliar, ErroCalculo } from "@/lib/nucleo/calculo";
import { BibliotecaImperio } from "@/lib/nucleo/bibliotecaImperio";
import { ClienteMcp, ferramentasDoMcp, lerServidoresDoAmbiente } from "@/lib/nucleo/mcp";
import { criarRegistro, executarFerramenta, politica, ErroFerramenta, type CtxFerramenta } from "@/lib/nucleo/ferramentas";
import { Memoria } from "@/lib/nucleo/memoria";
import { subir, type Servidor } from "./helpers/servidores";

describe("calculadora exata", () => {
  it("faz contas com precedência, potência, funções e porcentagem", () => {
    expect(avaliar("2+3*4")).toBe(14);
    expect(avaliar("(2+3)*4")).toBe(20);
    expect(avaliar("2^3^2")).toBe(512);
    expect(avaliar("-2^2")).toBe(-4);
    expect(avaliar("2^-1")).toBe(0.5);
    expect(avaliar("(1250*12)/365")).toBeCloseTo(41.0958904109, 8);
    expect(avaliar("sqrt(144)+max(3,9,4)")).toBe(21);
    expect(avaliar("3,5*2")).toBe(7);
    expect(avaliar("200*15%")).toBe(30);
    expect(avaliar("10 % 3")).toBe(1);
    expect(avaliar("0.1+0.2")).toBe(0.3);
  });
  it("recusa o que não é conta, sem executar nada", () => {
    for (const ruim of ["1/0", "2+", "process.exit()", "alert(1)", "2**", "((((", "1;2", "a+1", "sqrt()", "9".repeat(5) + "^99999"]) expect(() => avaliar(ruim), ruim).toThrow(ErroCalculo);
    expect(() => avaliar("1+".repeat(200) + "1")).toThrow(ErroCalculo);
    expect(() => avaliar("(".repeat(80) + "1" + ")".repeat(80))).toThrow(ErroCalculo);
  });
});

describe("Biblioteca Império", () => {
  const b = new BibliotecaImperio();
  it("responde com fonte numerada, autor e trecho", () => {
    const f = b.consultar("o que Santo Agostinho diz sobre o coração inquieto", 3);
    expect(f.length).toBeGreaterThan(0);
    expect(f[0]).toMatchObject({ n: 1, origem: "biblioteca", titulo: "Confissões", autor: "Santo Agostinho" });
    expect(f.map((x) => x.n)).toEqual(f.map((_, i) => i + 1));
  });
  it("sem evidência não chuta: devolve vazio", () => {
    expect(b.consultar("xqzv wvkj plmn", 4)).toEqual([]);
  });
  it("indexa as notas do Obsidian como fonte própria", async () => {
    const { documentosDoCofre } = await import("@/lib/nucleo/bibliotecaImperio");
    const com = new BibliotecaImperio(documentosDoCofre([{ caminho: "Diário/Projeto Aurora.md", texto: "---\ntags: [x]\n---\nO Projeto Aurora é a migração do servidor de arquivos para a nuvem, com prazo em março." }]));
    const f = com.consultar("projeto aurora migração servidor", 2);
    expect(f[0]).toMatchObject({ origem: "obsidian", titulo: "Projeto Aurora" });
    expect(f[0].trecho).not.toContain("tags:");
  });
  it("confere citações: só vale o [n] que existe", async () => {
    const { verificarCitacoes } = await import("@/lib/nucleo/bibliotecaImperio");
    const f = b.consultar("prudência virtude", 2);
    const r = verificarCitacoes(`Segundo [1] e também [7].`, f);
    expect(r.validas).toEqual([1]);
    expect(r.invalidas).toEqual([7]);
  });
});

describe("arquivos: só dentro da pasta liberada", () => {
  let raiz = "";
  let fora = "";
  const ctx = (): CtxFerramenta => ({ memoria: new Memoria(), biblioteca: new BibliotecaImperio(), agora: Date.now(), arquivosRaiz: raiz });
  const reg = criarRegistro();
  const run = (nome: string, args: unknown) => executarFerramenta(reg.obter(nome)!, args, ctx());
  beforeAll(async () => {
    raiz = await fs.mkdtemp(path.join(os.tmpdir(), "maximus-raiz-"));
    fora = await fs.mkdtemp(path.join(os.tmpdir(), "maximus-fora-"));
    await fs.writeFile(path.join(fora, "segredo.txt"), "NÃO PODE VAZAR");
    await fs.mkdir(path.join(raiz, "notas"));
    await fs.writeFile(path.join(raiz, "notas", "plano.md"), "# Plano\nTreinar 3x por semana");
    await fs.writeFile(path.join(raiz, ".oculto.md"), "x");
    await fs.symlink(fora, path.join(raiz, "atalho"));
    await fs.symlink(path.join(fora, "segredo.txt"), path.join(raiz, "link.txt"));
  });
  afterAll(async () => {
    await fs.rm(raiz, { recursive: true, force: true });
    await fs.rm(fora, { recursive: true, force: true });
  });
  it("lista e lê o que está na pasta", async () => {
    expect((await run("arquivos.listar", {})).texto).toContain("notas");
    expect((await run("arquivos.ler", { caminho: "notas/plano.md" })).texto).toContain("Treinar 3x");
  });
  it("barra caminho absoluto, '..', atalhos para fora, ocultos e tipos que não são texto", async () => {
    for (const caminho of ["/etc/passwd", "../maximus-fora/segredo.txt", "notas/../../segredo.txt", "atalho/segredo.txt", "link.txt", ".oculto.md", "notas/plano.exe"]) {
      await expect(run("arquivos.ler", { caminho }), caminho).rejects.toThrow(ErroFerramenta);
    }
    await expect(run("arquivos.listar", { caminho: "atalho" })).rejects.toThrow(/fora|ocult|encontrei/);
    expect((await run("arquivos.listar", {})).texto).not.toContain("atalho");
  });
  it("sem a pasta configurada não há acesso nenhum", async () => {
    await expect(executarFerramenta(reg.obter("arquivos.ler")!, { caminho: "notas/plano.md" }, { ...ctx(), arquivosRaiz: undefined })).rejects.toThrow(/não está ligado/);
  });
  it("escrever cria, não sobrescreve sem pedir, e apagar remove só arquivo", async () => {
    expect((await run("arquivos.escrever", { caminho: "saidas/resumo.md", conteudo: "# oi" })).texto).toContain("Criei");
    expect(await fs.readFile(path.join(raiz, "saidas", "resumo.md"), "utf8")).toBe("# oi");
    await expect(run("arquivos.escrever", { caminho: "saidas/resumo.md", conteudo: "outro" })).rejects.toThrow(/já existe/);
    await expect(run("arquivos.escrever", { caminho: "atalho/novo.md", conteudo: "x" })).rejects.toThrow(ErroFerramenta);
    expect(await fs.readdir(fora)).toEqual(["segredo.txt"]);
    await expect(run("arquivos.apagar", { caminho: "saidas" })).rejects.toThrow();
    await run("arquivos.apagar", { caminho: "saidas/resumo.md" });
    await expect(fs.stat(path.join(raiz, "saidas", "resumo.md"))).rejects.toThrow();
  });
  it("política: ler é livre; escrever pede aprovação (salvo 'agir'); apagar sempre pede", () => {
    expect(politica(reg.obter("arquivos.ler")!, "sugerir").exigeAprovacao).toBe(false);
    expect(politica(reg.obter("arquivos.escrever")!, "sugerir").exigeAprovacao).toBe(true);
    expect(politica(reg.obter("arquivos.escrever")!, "agir").exigeAprovacao).toBe(false);
    expect(politica(reg.obter("arquivos.apagar")!, "agir").exigeAprovacao).toBe(true);
  });
});

describe("web: leitor de página real (laço local liberado só no teste)", () => {
  let s: Servidor;
  beforeAll(async () => {
    s = await subir((r) => (r.url === "/pagina" ? { corpo: "<html><head><title>Estoicismo</title></head><body><p>O estoicismo ensina a distinguir o que depende de nós do que não depende.</p></body></html>", headers: { "Content-Type": "text/html; charset=utf-8" } } : { status: 404, corpo: "x" }));
  });
  afterAll(() => s.fechar());
  it("lê o texto da página; recusa rede interna quando o laço não está liberado", async () => {
    const reg = criarRegistro();
    const base = { memoria: new Memoria(), biblioteca: new BibliotecaImperio(), agora: Date.now() };
    const aberto = { resolver: async () => [{ address: "127.0.0.1", family: 4 as const }], permitirPrivado: true, portasExtras: [s.porta] };
    const url = `http://pagina.exemplo.org:${s.porta}/pagina`;
    const r = await executarFerramenta(reg.obter("web.ler")!, { url }, { ...base, leitor: aberto });
    expect(r.texto).toContain("Estoicismo");
    expect(r.texto).toContain("distinguir o que depende de nós");
    await expect(executarFerramenta(reg.obter("web.ler")!, { url }, { ...base, leitor: { resolver: aberto.resolver } })).rejects.toThrow(/porta|público|portas/i);
    await expect(executarFerramenta(reg.obter("web.ler")!, { url: "http://169.254.169.254/latest/meta-data" }, base)).rejects.toThrow(ErroFerramenta);
  });
  it("argumento inválido vira erro claro e sem nova tentativa", async () => {
    const reg = criarRegistro();
    const e = await executarFerramenta(reg.obter("calculo.avaliar")!, { expressao: 5 }, { memoria: new Memoria(), biblioteca: new BibliotecaImperio(), agora: 0 }).catch((x) => x);
    expect(e).toBeInstanceOf(ErroFerramenta);
    expect((e as ErroFerramenta).tentarDeNovo).toBe(false);
  });
});

describe("MCP: protocolo real por HTTP", () => {
  let json: Servidor;
  let sse: Servidor;
  const ferramentas = [
    { name: "buscar_nota", description: "Busca uma nota", inputSchema: { type: "object", required: ["q"], properties: { q: { type: "string" } } }, annotations: { readOnlyHint: true } },
    { name: "enviar_aviso", description: "Envia um aviso", inputSchema: { type: "object", required: ["texto"] } },
  ];
  const rpc = (modo: "json" | "sse") => (r: { json: unknown; headers: Record<string, unknown> }) => {
    const m = r.json as { id?: number; method: string; params?: { name?: string; arguments?: Record<string, unknown> } };
    if (r.headers.authorization !== "Bearer token-do-mcp-1234") return { status: 401, corpo: "no" };
    const responder = (result: unknown) => (modo === "json" ? { json: { jsonrpc: "2.0", id: m.id, result }, headers: { "Mcp-Session-Id": "sessao-abc" } } : { corpo: `event: message\ndata: ${JSON.stringify({ jsonrpc: "2.0", id: m.id, result })}\n\n`, headers: { "Content-Type": "text/event-stream", "Mcp-Session-Id": "sessao-abc" } });
    if (m.method === "notifications/initialized") return { status: 202, corpo: "" };
    if (m.method === "initialize") return responder({ protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "falso", version: "1" } });
    if (r.headers["mcp-session-id"] !== "sessao-abc") return { status: 400, corpo: "sem sessão" };
    if (m.method === "tools/list") return responder({ tools: ferramentas });
    if (m.method === "tools/call") return m.params?.name === "buscar_nota" ? responder({ content: [{ type: "text", text: `nota sobre ${String(m.params.arguments?.q)}` }] }) : responder({ content: [{ type: "text", text: "falhou lá dentro" }], isError: true });
    return { json: { jsonrpc: "2.0", id: m.id, error: { code: -32601, message: "método desconhecido" } } };
  };
  beforeAll(async () => {
    json = await subir(rpc("json") as never);
    sse = await subir(rpc("sse") as never);
  });
  afterAll(async () => {
    await json.fechar();
    await sse.fechar();
  });
  const ctx = () => ({ memoria: new Memoria(), biblioteca: new BibliotecaImperio(), agora: Date.now() });

  for (const modo of ["json", "sse"] as const) {
    it(`descobre e chama ferramentas (resposta em ${modo}) com sessão e token`, async () => {
      const s = modo === "json" ? json : sse;
      const cli = new ClienteMcp({ nome: "notas", url: s.url, token: "token-do-mcp-1234", confiavel: true });
      const fs_ = await ferramentasDoMcp(cli);
      expect(fs_.map((f) => f.nome)).toEqual(["mcp.notas.buscar_nota", "mcp.notas.enviar_aviso"]);
      const [busca, aviso] = fs_;
      expect(busca.risco).toBe("leitura"); // somente leitura declarado + servidor confiável
      expect(aviso.risco).toBe("externa");
      expect((await executarFerramenta(busca, { q: "reunião" }, ctx())).texto).toBe("nota sobre reunião");
      await expect(executarFerramenta(busca, {}, ctx())).rejects.toThrow(/obrigat/);
      await expect(executarFerramenta(aviso, { texto: "oi" }, ctx())).rejects.toThrow(/informou erro/);
      expect(s.reqs.some((r) => (r.json as { method?: string })?.method === "notifications/initialized")).toBe(true);
    });
  }
  it("sem 'confiável', até a ferramenta somente-leitura pede aprovação; token errado é recusado", async () => {
    const cli = new ClienteMcp({ nome: "notas", url: json.url, token: "token-do-mcp-1234" });
    const [busca] = await ferramentasDoMcp(cli);
    expect(politica(busca, "agir").exigeAprovacao).toBe(true);
    const ruim = new ClienteMcp({ nome: "notas", url: json.url, token: "token-errado-9999" });
    await expect(ruim.listar()).rejects.toThrow(/401/);
  });
  it("só aceita servidores https (ou localhost liberado) e rejeita configuração torta", () => {
    const ok = lerServidoresDoAmbiente(JSON.stringify([{ nome: "alfa", url: "https://mcp.exemplo.com/mcp" }, { nome: "beta", url: "http://mcp.exemplo.com/mcp" }, { nome: "gama", url: "http://127.0.0.1:9/mcp" }, { nome: "A!", url: "https://x.com" }, { nome: "alfa", url: "https://outro.com" }]));
    expect(ok.servidores.map((s) => s.nome)).toEqual(["alfa"]);
    expect(ok.erros).toHaveLength(4);
    expect(lerServidoresDoAmbiente(JSON.stringify([{ nome: "gama", url: "http://127.0.0.1:9/mcp" }]), true).servidores).toHaveLength(1);
    expect(lerServidoresDoAmbiente("{lixo").erros[0]).toMatch(/JSON/);
  });
});
