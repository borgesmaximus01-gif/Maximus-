import { describe, expect, it } from "vitest";
import { aulaDaWikipedia, aulaDeJson, idDaAula } from "@/lib/aulaLivre";
import { conferirCompletar, dicaCompletar } from "@/lib/aula";
import { PALCO_VAZIO, assinarPalco, definirPalco, lerPalco, limparPalco, quebrarLinhas } from "@/lib/aulaPalco";
import { escolherAgente, rankearAgentes } from "@/lib/agenteAuto";
import { AGENTS } from "@/lib/agents";
import { PROVEDORES, SEM_CHAVE } from "@/lib/cerebroia";
import { Conselho, PREFERIDOS, comIaAberta, conselhoDosCabecalhos, cabecalhoDoConselho, montarCompleto, H_CONSELHO } from "@/lib/conselho";
import { TAREFAS, mensagensDaFabrica } from "@/lib/fabrica/ia";

const passo = (n: number) => ({ titulo: `Passo ${n}`, fala: `O professor explica o passo ${n} com calma e clareza.`, quadro: ["ponto um", "ponto dois"], pergunta: { texto: "Qual é a certa?", opcoes: ["a", "b", "c"], certa: n % 3, porque: "Porque sim, explicado." } });
const aula = { titulo: "Fotossíntese", resumo: "Como as plantas fazem comida.", passos: [1, 2, 3, 4, 5].map(passo) };

describe("aula sobre qualquer tema: JSON da IA", () => {
  it("aceita o objeto puro, cercado de crases ou com comentário em volta", () => {
    for (const t of [JSON.stringify(aula), "```json\n" + JSON.stringify(aula) + "\n```", "Claro! Aqui está:\n" + JSON.stringify(aula) + "\nEspero que ajude."]) {
      const c = aulaDeJson(t, "fotossíntese");
      expect(c?.passos.length).toBe(5);
      expect(c?.id).toBe(idDaAula("fotossíntese"));
      expect(c!.id.length).toBeLessThanOrEqual(30);
      expect(c?.professor).toBe("logos");
    }
  });
  it("recusa o que não é aula: sem JSON, poucos passos, 4 opções, 'certa' fora do intervalo", () => {
    expect(aulaDeJson("sem json aqui", "x")).toBeNull();
    expect(aulaDeJson("{quebrado", "x")).toBeNull();
    expect(aulaDeJson(JSON.stringify({ ...aula, passos: aula.passos.slice(0, 2) }), "x")).toBeNull();
    expect(aulaDeJson(JSON.stringify({ ...aula, passos: [{ ...passo(1), pergunta: { ...passo(1).pergunta, opcoes: ["a", "b", "c", "d"] } }, passo(2), passo(3)] }), "x")).toBeNull();
    expect(aulaDeJson(JSON.stringify({ ...aula, passos: [{ ...passo(1), pergunta: { ...passo(1).pergunta, certa: 3 } }, passo(2), passo(3)] }), "x")).toBeNull();
  });
  it("o id é estável por tema e muda de um tema para outro", () => {
    expect(idDaAula("Buracos Negros")).toBe(idDaAula("buracos  negros!"));
    expect(idDaAula("a")).not.toBe(idDaAula("b"));
  });
  it("o pedido à IA existe, pede JSON e vai pelo agente Logos", () => {
    expect(TAREFAS).toContain("aulaviva");
    const m = mensagensDaFabrica("aulaviva", { tema: "juros compostos" });
    expect(m[1].content).toContain("juros compostos");
    expect(m[1].content).toMatch(/JSON/);
    expect(m[0].content).toContain(AGENTS.logos.name);
  });
});

const VERBETE = [
  "A fotossíntese é o processo pelo qual plantas, algas e algumas bactérias transformam luz em energia química armazenada.",
  "Ela acontece principalmente nas folhas, dentro de organelas chamadas cloroplastos, que contêm clorofila verde.",
  "Durante o processo, a planta absorve dióxido de carbono do ar e água do solo para produzir glicose.",
  "Como resultado, o oxigênio é liberado na atmosfera, e a vida animal depende desse gás em 2026 e sempre.",
  "A etapa luminosa depende da luz do sol e ocorre nas membranas dos tilacoides dentro dos cloroplastos.",
  "A etapa química, também chamada ciclo de Calvin, usa a energia obtida para montar moléculas de açúcar.",
  "A velocidade da fotossíntese varia com a intensidade da luz, a temperatura e a disponibilidade de água.",
  "Pesquisadores estudam esse processo para melhorar a produtividade agrícola e a captura de carbono.",
].join(" ");

describe("aula sem IA: a partir da Wikipédia", () => {
  const c = aulaDaWikipedia("fotossíntese", "Fotossíntese", VERBETE);
  it("monta passos com fala, quadro e pergunta de completar válida", () => {
    expect(c).not.toBeNull();
    expect(c!.passos.length).toBeGreaterThanOrEqual(3);
    for (const p of c!.passos) {
      expect(p.fala.length).toBeGreaterThan(40);
      expect(p.quadro.length).toBeGreaterThan(0);
      expect(p.quadro.every((q) => q.length <= 81)).toBe(true);
      const digitar = p.pergunta.tipo === "completar";
      if (!digitar) {
        expect(p.pergunta.opcoes).toHaveLength(3);
        expect(new Set(p.pergunta.opcoes).size).toBe(3);
      }
      const certa = digitar ? p.pergunta.resposta! : p.pergunta.opcoes[p.pergunta.certa];
      expect(p.fala).toContain(certa); // a resposta certa está no texto que o professor leu
      expect(p.pergunta.texto).toContain("_____");
      expect(p.pergunta.texto).not.toContain(certa + " "); // a lacuna escondeu a resposta
    }
    expect(c!.resumo).toMatch(/sem IA/);
  });
  it("é determinística", () => {
    expect(aulaDaWikipedia("fotossíntese", "Fotossíntese", VERBETE)).toEqual(c);
  });
  it("texto curto ou ruim vira null, nunca uma aula vazia", () => {
    expect(aulaDaWikipedia("x", "X", "Texto curto demais para uma aula.")).toBeNull();
    expect(aulaDaWikipedia("x", "X", "")).toBeNull();
  });
});

describe("palco da sala 3D", () => {
  it("publica, avisa os ouvintes e limpa", () => {
    let n = 0;
    const sair = assinarPalco(() => n++);
    definirPalco({ ativo: true, titulo: "Aula", linhas: ["a"], falando: true });
    expect(lerPalco().falando).toBe(true);
    limparPalco();
    expect(lerPalco()).toEqual(PALCO_VAZIO);
    sair();
    definirPalco({ ativo: true });
    expect(n).toBe(2);
    limparPalco();
  });
  it("quebra linhas pela largura medida", () => {
    const l = quebrarLinhas("um dois três quatro cinco seis sete", 12, (s) => s.length);
    expect(l.every((x) => x.length <= 12 || !x.includes(" "))).toBe(true);
    expect(l.join(" ")).toBe("um dois três quatro cinco seis sete");
  });
});

describe("agentes nos bastidores", () => {
  it("escolhe o especialista pelo assunto e cai no Max sem sinal claro", () => {
    expect(escolherAgente("oi, tudo bem?", "jarvis")).toBe("max");
    const r = rankearAgentes("preciso de um plano de marketing e vendas para meu produto", "carreira");
    expect(AGENTS[r[0].id]).toBeDefined();
    expect(r[0].pontos).toBeGreaterThanOrEqual(r.at(-1)!.pontos);
  });
  it("sempre devolve um agente que existe, e o comando explícito vale", () => {
    for (const t of ["", "x", "treino de perna e dieta", "contrato, direito e lei", "segurança e senhas", "<script>".repeat(40)]) expect(AGENTS[escolherAgente(t, "jarvis")]).toBeDefined();
    expect(escolherAgente("qualquer coisa", "jarvis", "honor")).toBe("honor");
    expect(escolherAgente("qualquer coisa", "jarvis", "nao-existe")).toBe("max");
  });
});

describe("modelos grandes e IA aberta", () => {
  it("GPT-OSS 120B e Kimi 1T estão na NVIDIA; a IA aberta não pede chave", () => {
    const nv = PROVEDORES.nvidia.sugestoes.map((s) => s.id);
    expect(nv).toContain("openai/gpt-oss-120b");
    expect(nv).toContain("moonshotai/kimi-k2-instruct");
    expect(PROVEDORES.openrouter.sugestoes.map((s) => s.id)).toContain("openai/gpt-oss-120b:free");
    expect("semChave" in PROVEDORES.aberta).toBe(true);
    expect(PROVEDORES.aberta.base.startsWith("https://")).toBe(true);
  });
  it("com só a chave da NVIDIA o conselho completo junta os modelos grandes sem repetir", () => {
    const m = montarCompleto({ nvidia: "nvapi-chave-de-teste-123" });
    const ids = m.map((x) => x.m);
    expect(ids.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain("openai/gpt-oss-120b");
    expect(m.every((x) => x.p === "nvidia")).toBe(true);
  });
  it("PREFERIDOS não repete o mesmo modelo no mesmo provedor", () => {
    const k = PREFERIDOS.map((x) => `${x.p}|${x.m}`);
    expect(new Set(k).size).toBe(k.length);
  });
  it("ligar a IA aberta cria ou completa o conselho, e o cabeçalho é aceito pelo servidor", () => {
    const novo = comIaAberta(null);
    expect(Conselho.safeParse(novo).success).toBe(true);
    expect(novo.chaves.aberta).toBe(SEM_CHAVE);
    const comNv = comIaAberta({ chaves: { nvidia: "nvapi-chave-de-teste-123" }, membros: [{ p: "nvidia", m: "openai/gpt-oss-120b" }], sempre: false });
    expect(comNv.membros).toHaveLength(2);
    expect(comIaAberta(comNv).membros).toHaveLength(2);
    const h = new Headers(cabecalhoDoConselho(comNv));
    const s = conselhoDosCabecalhos(h);
    expect(s).not.toBe("invalido");
    expect(s && s !== "invalido" ? s.vozes.map((v) => v.cfg.base) : []).toContain(PROVEDORES.aberta.base);
    expect(h.get(H_CONSELHO)).not.toBeNull();
  });
});

describe("chamada ao provedor aberto", () => {
  it("não manda Authorization sem chave, e manda com chave", async () => {
    const { conversarUmaVez } = await import("@/lib/llmstream");
    const { vi } = await import("vitest");
    const sse = () => new Response(JSON.stringify({ choices: [{ message: { content: "ok" } }] }), { status: 200, headers: { "content-type": "application/json" } });
    const f = vi.fn(async () => sse());
    vi.stubGlobal("fetch", f);
    try {
      const cfg = { base: PROVEDORES.aberta.base, model: "openai" };
      expect(await conversarUmaVez(SEM_CHAVE, [{ role: "user", content: "oi" }], new AbortController().signal, 50, 100, cfg)).toBe("ok");
      const h1 = (f.mock.calls[0] as unknown as [string, { headers: Record<string, string> }])[1].headers;
      expect(h1.Authorization).toBeUndefined();
      await conversarUmaVez("nvapi-chave-de-teste-123", [{ role: "user", content: "oi" }], new AbortController().signal, 50, 100, cfg);
      const h2 = (f.mock.calls[1] as unknown as [string, { headers: Record<string, string> }])[1].headers;
      expect(h2.Authorization).toBe("Bearer nvapi-chave-de-teste-123");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});


describe("aula didática: tipos de pergunta, exemplo, esquema e revisão", () => {
  const rica = {
    titulo: "Juros compostos",
    resumo: "Juros sobre juros.",
    revisao: ["Juros incidem sobre o saldo, não só sobre o capital.", "Tempo pesa mais que taxa."],
    passos: [
      { ...passo(1), exemplo: "R$ 100 a 10% ao mês viram R$ 110 e depois R$ 121.", esquema: ["Capital", "Juros do mês", "Novo saldo"] },
      { ...passo(2), pergunta: { tipo: "vf", texto: "Juros compostos rendem sobre o saldo já com juros.", certa: 0, porque: "É exatamente a definição." } },
      { ...passo(3), pergunta: { tipo: "completar", texto: "Juros sobre juros chamam-se juros _____.", resposta: "compostos", aceitas: ["composto"], dica: "Não são simples.", porque: "Compostos." } },
    ],
  };
  it("aceita escolha, verdadeiro/falso e completar, com exemplo, esquema e revisão", () => {
    const c = aulaDeJson(JSON.stringify(rica), "juros");
    expect(c).not.toBeNull();
    expect(c!.passos[0].exemplo).toMatch(/R\$ 100/);
    expect(c!.passos[0].esquema).toEqual(["Capital", "Juros do mês", "Novo saldo"]);
    expect(c!.revisao).toHaveLength(2);
    expect(c!.passos[1].pergunta).toMatchObject({ tipo: "vf", opcoes: ["Verdadeiro", "Falso"], certa: 0 });
    expect(c!.passos[2].pergunta).toMatchObject({ tipo: "completar", resposta: "compostos", opcoes: [] });
  });
  it("verdadeiro/falso aceita booleano; completar sem lacuna ganha uma; esquema ruim é ignorado sem derrubar a aula", () => {
    const x = { ...rica, passos: [{ ...rica.passos[0], esquema: ["só uma"] }, { ...rica.passos[1], pergunta: { tipo: "vf", texto: "Afirmação para julgar aqui.", certa: false, porque: "x" } }, { ...rica.passos[2], pergunta: { tipo: "completar", texto: "Juros sobre juros chamam-se", resposta: "compostos" } }] };
    const c = aulaDeJson(JSON.stringify(x), "juros");
    expect(c).not.toBeNull();
    expect(c!.passos[0].esquema).toBeUndefined();
    expect(c!.passos[1].pergunta.certa).toBe(1);
    expect(c!.passos[2].pergunta.texto).toContain("_____");
  });
  it("recusa completar sem resposta e verdadeiro/falso com certa fora de 0..1", () => {
    expect(aulaDeJson(JSON.stringify({ ...rica, passos: [rica.passos[0], rica.passos[1], { ...rica.passos[2], pergunta: { tipo: "completar", texto: "Frase com _____ aqui." } }] }), "j")).toBeNull();
    expect(aulaDeJson(JSON.stringify({ ...rica, passos: [rica.passos[0], { ...rica.passos[1], pergunta: { tipo: "vf", texto: "Afirmação para julgar aqui.", certa: 2 } }, rica.passos[2]] }), "j")).toBeNull();
  });
  it("conferirCompletar ignora acento, caixa e artigo, aceita sinônimos e 1 erro de digitação em palavra longa", () => {
    const q = { texto: "x _____", opcoes: [], certa: 0, porque: "", tipo: "completar" as const, resposta: "fotossíntese", aceitas: ["clorofila"] };
    expect(conferirCompletar(q, "Fotossintese")).toBe(true);
    expect(conferirCompletar(q, "a fotossíntese")).toBe(true);
    expect(conferirCompletar(q, "CLOROFILA")).toBe(true);
    expect(conferirCompletar(q, "fotossintesse")).toBe(true); // 1 letra a mais
    expect(conferirCompletar(q, "respiração")).toBe(false);
    expect(conferirCompletar(q, "")).toBe(false);
    const curta = { ...q, resposta: "sol", aceitas: [] };
    expect(conferirCompletar(curta, "sal")).toBe(false); // palavra curta: sem tolerância
    expect(conferirCompletar({ ...q, resposta: "1989", aceitas: [] }, " 1989 ")).toBe(true);
  });
  it("a dica não entrega a resposta", () => {
    const q = { texto: "x _____", opcoes: [], certa: 0, porque: "", tipo: "completar" as const, resposta: "compostos" };
    expect(dicaCompletar(q)).toBe("Começa com “c” e tem 9 letras.");
    expect(dicaCompletar({ ...q, dica: "Pense em bola de neve." })).toBe("Pense em bola de neve.");
  });
  it("o pedido à IA descreve os tipos de pergunta, o esquema e a revisão", () => {
    const m = mensagensDaFabrica("aulaviva", { tema: "juros" }).map((x) => x.content).join("\n");
    for (const w of ["completar", "vf", "esquema", "revisao", "gancho", "analogia"]) expect(m).toContain(w);
  });
});
