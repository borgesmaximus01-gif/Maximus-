import { describe, expect, it } from "vitest";
import { apagarDecisao, paraRevisar, registrar, registrarResultado, lerDecisoes, gravarDecisoes, CHAVE_DECISOES } from "@/lib/nucleo/decisoes";
import { adicionar, buscarReflexoes, humorMedio, inicioDaSemana, semanalFeita, sequenciaSemanal } from "@/lib/nucleo/reflexoes";
import { contestar, pedidoDeContestacao } from "@/lib/nucleo/contestador";
import { avaliar, resumo, type Sinais } from "@/lib/nucleo/diagnostico";
import { exportar, importar, guardarRetomada, lerRetomada, SEGREDOS } from "@/lib/nucleo/continuidade";

const mem = (ini: Record<string, string> = {}) => { const d = { ...ini }; return { d, getItem: (k: string) => d[k] ?? null, setItem: (k: string, v: string) => void (d[k] = v) }; };

describe("Memória de Decisões", () => {
  const base = { titulo: "Mudar de emprego", contexto: "c", escolha: "Ficar", alternativas: ["Sair"], expectativa: "Estabilidade", revisarEm: "2027-01-10" };
  it("registra, vence na data e fecha com resultado", () => {
    let l = registrar([], base, "2026-12-13");
    expect(paraRevisar(l, "2026-12-20")).toHaveLength(0);
    expect(paraRevisar(l, "2027-01-10")).toHaveLength(1);
    l = registrarResultado(l, l[0].id, "Deu certo", "Esperar ajudou", "2027-01-11");
    expect(paraRevisar(l, "2027-02-01")).toHaveLength(0);
    expect(l[0]).toMatchObject({ resultado: "Deu certo", revisada: "2027-01-11" });
    expect(apagarDecisao(l, l[0].id)).toEqual([]);
  });
  it("recusa revisão no passado e persiste com validação", () => {
    expect(() => registrar([], { ...base, revisarEm: "2026-01-01" }, "2026-12-13")).toThrow(/passado/);
    const a = mem();
    const l = registrar([], base, "2026-12-13");
    expect(gravarDecisoes(l, a)).toBe(true);
    a.d[CHAVE_DECISOES] = JSON.stringify([...l, { lixo: 1 }]);
    expect(lerDecisoes(a)).toHaveLength(1);
  });
});

describe("Reflexões", () => {
  it("semana começa na segunda e a reflexão semanal é detectada", () => {
    expect(inicioDaSemana("2026-12-13")).toBe("2026-12-07"); // domingo
    expect(inicioDaSemana("2026-12-14")).toBe("2026-12-14"); // segunda
    const l = adicionar([], { data: "2026-12-09", tipo: "semanal", texto: "Aprendi X", tags: [" Foco "] });
    expect(l[0].tags).toEqual(["foco"]);
    expect(semanalFeita(l, "2026-12-13")).toBe(true);
    expect(semanalFeita(l, "2026-12-14")).toBe(false);
  });
  it("sequência semanal conta semanas seguidas e tolera a semana atual ainda aberta", () => {
    let l = adicionar([], { data: "2026-11-25", tipo: "semanal", texto: "a", tags: [] });
    l = adicionar(l, { data: "2026-12-02", tipo: "semanal", texto: "b", tags: [] });
    l = adicionar(l, { data: "2026-12-09", tipo: "semanal", texto: "c", tags: [] });
    expect(sequenciaSemanal(l, "2026-12-13")).toBe(3);
    expect(sequenciaSemanal(l, "2026-12-16")).toBe(3); // semana de 14/12 ainda sem reflexão
    expect(sequenciaSemanal(l, "2026-12-30")).toBe(0);
  });
  it("busca ignora acento e humor médio não inventa dado", () => {
    let l = adicionar([], { data: "2026-12-10", tipo: "livre", texto: "Reflexão sobre hábito", humor: 4, tags: [] });
    l = adicionar(l, { data: "2026-12-11", tipo: "diaria", texto: "Dia difícil", humor: 2, tags: [] });
    expect(buscarReflexoes(l, "reflexao")).toHaveLength(1);
    expect(humorMedio(l, "2026-12-13")).toBe(3);
    expect(humorMedio([], "2026-12-13")).toBeNull();
  });
});

describe("Contestador", () => {
  it("o pedido leva a instrução e a afirmação", () => {
    expect(pedidoDeContestacao("Vou investir tudo em X", "tenho 30 anos")).toMatch(/Contestador[\s\S]*Vou investir tudo em X[\s\S]*tenho 30 anos/);
  });
  const resp = (corpo: unknown, ok = true) => (async () => ({ ok, json: async () => corpo }) as Response) as unknown as typeof fetch;
  it("com IA devolve a contestação e os modelos reais", async () => {
    const r = await contestar("Vou largar tudo e abrir um negócio", "", resp({ text: "1) premissas...", source: "llm", modelos: ["groq · gpt-oss"] }), {});
    expect(r).toMatchObject({ ok: true, texto: "1) premissas...", modelos: ["groq · gpt-oss"] });
  });
  it("sem IA não finge: explica o motivo", async () => {
    const r = await contestar("Vou largar tudo e abrir um negócio", "", resp({ text: "resposta local", source: "local" }), {});
    expect(r.ok).toBe(false);
    expect(!r.ok && r.motivo).toMatch(/não vou inventar/);
  });
  it("entrada curta e rede caída são tratadas", async () => {
    expect((await contestar("oi", "", resp({}), {})).ok).toBe(false);
    const falha = (async () => { throw new Error("x"); }) as unknown as typeof fetch;
    expect(await contestar("Plano com detalhes suficientes", "", falha, {})).toMatchObject({ ok: false });
  });
});

describe("Autodiagnóstico", () => {
  const sinais = (p: Partial<Sinais> = {}): Sinais => ({ online: true, armazenamentoLocal: true, usado: 1e6, cota: 1e9, webgl: true, serviceWorker: true, memoriaGB: 8, nucleos: 8, servidor: { orcamento: [{ provedor: "groq", usadoHoje: 10, limiteDia: 200, recusadas: 0 }], registro: { chamaveis: 4, total: 8 } }, ...p });
  it("tudo bem: nada em atenção", () => {
    const r = resumo(avaliar(sinais()));
    expect(r.falha + r.atencao).toBe(0);
  });
  it("aponta falhas reais com sugestão", () => {
    const it = avaliar(sinais({ armazenamentoLocal: false, online: false, servidor: { orcamento: [{ provedor: "groq", usadoHoje: 195, limiteDia: 200, recusadas: 3 }], registro: { chamaveis: 0, total: 8 } } }));
    expect(it.find((i) => i.id === "armazenamento")!.situacao).toBe("falha");
    expect(it.find((i) => i.id === "rede")!.situacao).toBe("atencao");
    expect(it.find((i) => i.id === "orcamento")!.situacao).toBe("atencao");
    expect(it.find((i) => i.id === "modelos")).toMatchObject({ situacao: "falha" });
    expect(it.find((i) => i.id === "modelos")!.sugestao).toBeTruthy();
  });
  it("servidor mudo vira 'desconhecido', não 'ok'", () => {
    const it = avaliar(sinais({ servidor: { orcamento: null, registro: null } }));
    expect(it.find((i) => i.id === "orcamento")!.situacao).toBe("desconhecido");
    expect(it.find((i) => i.id === "modelos")!.situacao).toBe("desconhecido");
  });
});

describe("Protocolo de Continuidade", () => {
  it("exporta sem segredos e restaura em outro armazém", async () => {
    const a = mem({ "maximus.v1": '{"goals":[]}', "maximus.decisoes.v1": "[]", "maximus.conexoes.v1": '{"groq":"segredo"}', "maximus.conselho.v1": '{"k":"segredo"}' });
    const { arquivo, chaves } = await exportar(a);
    expect(chaves.sort()).toEqual(["maximus.decisoes.v1", "maximus.v1"]);
    expect(JSON.stringify(arquivo)).not.toContain("segredo");
    for (const s of SEGREDOS) expect(arquivo.itens[s]).toBeUndefined();
    const b = mem();
    const r = await importar(JSON.stringify(arquivo), b);
    expect(r).toMatchObject({ ok: true });
    expect(b.d["maximus.v1"]).toBe('{"goals":[]}');
  });
  it("recusa arquivo adulterado e lixo", async () => {
    const { arquivo } = await exportar(mem({ "maximus.v1": "{}" }));
    arquivo.itens["maximus.v1"] = '{"x":1}';
    expect(await importar(JSON.stringify(arquivo), mem())).toMatchObject({ ok: false, motivo: expect.stringMatching(/hash/) });
    expect(await importar("{ruim", mem())).toMatchObject({ ok: false });
    expect(await importar('{"v":2}', mem())).toMatchObject({ ok: false });
  });
  it("ignora chaves fora da lista permitida, mesmo com hash correto", async () => {
    const { arquivo } = await exportar(mem({ "maximus.v1": "{}" }));
    const itens = { ...arquivo.itens, "maximus.conexoes.v1": '{"groq":"x"}' };
    const keys = Object.keys(itens).sort();
    const bytes = new TextEncoder().encode(JSON.stringify(keys.map((k) => [k, itens[k as keyof typeof itens]])));
    const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((x) => x.toString(16).padStart(2, "0")).join("");
    const b = mem();
    const r = await importar(JSON.stringify({ ...arquivo, itens, sha256: h }), b);
    expect(r).toMatchObject({ ok: true, ignoradas: ["maximus.conexoes.v1"] });
    expect(b.d["maximus.conexoes.v1"]).toBeUndefined();
  });
  it("retomada guarda e lê o ponto de continuidade", () => {
    const a = mem();
    expect(guardarRetomada(a, { aba: "cerebro", quando: 5, nota: "estava lendo" })).toBe(true);
    expect(lerRetomada(a)).toEqual({ aba: "cerebro", quando: 5, nota: "estava lendo" });
    expect(lerRetomada(mem())).toBeNull();
  });
});
