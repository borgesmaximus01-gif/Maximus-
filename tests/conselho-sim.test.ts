import { afterEach, describe, expect, it, vi } from "vitest";
import { debaterVozes, conselhoDosCabecalhos, H_CONSELHO, reunirVozes, type ConselhoServidor } from "@/lib/conselho";
import { PROVEDORES } from "@/lib/cerebroia";
import { lerSse } from "@/lib/llmstream";

/**
 * Simulação em massa do conselho: milhares de cenários aleatórios (mas repetíveis: semente fixa) com provedores
 * simulados que acertam, erram (401/429/500), devolvem lixo, caem, ficam mudos ou demoram. Não prova que os modelos
 * reais são bons: prova que a orquestração se comporta, sem vazar chave nem travar, em qualquer combinação.
 */
function prng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const PROVS = ["openrouter", "nvidia", "groq", "gemini"] as const;
const BASE_DE = (p: (typeof PROVS)[number]) => PROVEDORES[p].base;
const hostDe = (url: string) => PROVS.find((p) => url.startsWith(BASE_DE(p)));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/* -------------------------------------------------------------------------- comportamentos simulados */
type Comp = "ok" | "big" | "flaky" | "e401" | "e429" | "e500" | "vazio" | "lixo" | "queda" | "lento";
const OKS: Comp[] = ["ok", "big", "flaky"];
const comp = (modelo: string) => modelo.split("/")[1].split("-")[0] as Comp;

const sseCom = (txt: string) =>
  new Response(new ReadableStream({ start(c) { const e = new TextEncoder(); c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: txt } }] })}\n\ndata: [DONE]\n\n`)); c.close(); } }), { status: 200 });

type Chamada = { url: string; auth: string; modelo: string; prompt: string };
function simula() {
  const chamadas: Chamada[] = [];
  const vezes = new Map<string, number>();
  vi.stubGlobal("fetch", (url: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const j = JSON.parse(String(init.body));
      const prompt = JSON.stringify(j.messages);
      chamadas.push({ url, auth: String((init.headers as Record<string, string>).Authorization), modelo: j.model, prompt });
      const n = (vezes.get(j.model) ?? 0) + 1;
      vezes.set(j.model, n);
      const c = comp(j.model);
      const sintese = prompt.includes("RESPOSTAS DOS ESPECIALISTAS");
      const txt = sintese ? "FINAL" : prompt.includes("RESPOSTAS DOS OUTROS") ? `revisao de ${j.model}` : `opiniao de ${j.model}`;
      const ok = () => resolve(j.stream ? sseCom(c === "big" && !sintese ? "x".repeat(20_000) : txt) : new Response(JSON.stringify({ choices: [{ message: { content: txt } }] }), { status: 200 }));
      init.signal?.addEventListener("abort", () => reject(new DOMException("abortado", "AbortError")), { once: true });
      switch (c) {
        case "ok":
        case "big":
          return ok();
        case "flaky":
          return n === 1 ? ok() : resolve(new Response("{}", { status: 500 }));
        case "e401":
          return resolve(new Response("{}", { status: 401 }));
        case "e429":
          return resolve(new Response("{}", { status: 429 }));
        case "e500":
          return resolve(new Response("{}", { status: 500 }));
        case "vazio":
          return resolve(j.stream ? sseCom("") : new Response(JSON.stringify({ choices: [{ message: { content: "" } }] }), { status: 200 }));
        case "lixo":
          return resolve(new Response(j.stream ? "data: {nao-json}\n\ndata: [DONE]\n\n" : "isso não é json", { status: 200 }));
        case "queda":
          return reject(new TypeError("fetch failed"));
        case "lento":
          return; // nunca responde: só o prazo (abort) encerra
      }
    }),
  );
  return chamadas;
}

type Cenario = { membros: { p: (typeof PROVS)[number]; m: string; chave: string }[]; juiz: number; sempre: boolean; debate: boolean };
function sorteio(rnd: () => number, comLento: boolean): Cenario {
  const n = 1 + Math.floor(rnd() * 6);
  const pesos: Comp[] = ["ok", "ok", "ok", "ok", "big", "flaky", "e401", "e429", "e500", "vazio", "lixo", "queda", ...(comLento ? (["lento"] as Comp[]) : [])];
  const chavePorProv: Record<string, string> = {};
  const membros = Array.from({ length: n }, (_, i) => {
    const p = PROVS[Math.floor(rnd() * 4)];
    chavePorProv[p] ??= `CHAVE-${p}-${Math.floor(rnd() * 1e9).toString(36)}-segredo`;
    return { p, m: `x/${pesos[Math.floor(rnd() * pesos.length)]}-${i}`, chave: chavePorProv[p] };
  });
  return { membros, juiz: Math.floor(rnd() * n), sempre: rnd() < 0.3, debate: rnd() < 0.5 };
}
const cabecalho = (c: Cenario) => {
  const k: Record<string, string> = {};
  for (const m of c.membros) k[m.p] = m.chave;
  return { [H_CONSELHO]: JSON.stringify({ k, m: c.membros.map((m) => [m.p, m.m]), j: [c.membros[c.juiz].p, c.membros[c.juiz].m], s: c.sempre ? 1 : 0, d: c.debate ? 1 : 0 }) };
};
const servidor = (c: Cenario): ConselhoServidor => {
  const r = conselhoDosCabecalhos(new Headers(cabecalho(c)));
  if (!r || r === "invalido") throw new Error("cenário inválido");
  return r;
};
const chavesDe = (c: Cenario) => [...new Set(c.membros.map((m) => m.chave))];
const vazaChave = (c: Cenario, texto: string) => chavesDe(c).some((k) => texto.includes(k));
const msgs = [{ role: "system" as const, content: "s" }, { role: "user" as const, content: "pergunta" }];

/* -------------------------------------------------------------------------- 1. cabeçalho: fuzz */
describe("simulação: cabeçalho do conselho com entrada hostil (5000 casos)", () => {
  it("nunca lança; só devolve null, inválido ou um conselho com chaves e endereços corretos", () => {
    const rnd = prng(1);
    const base = cabecalho(sorteio(prng(7), false))[H_CONSELHO];
    const lixo = ["", "{}", "[]", "null", "0", '"x"', "{\"k\":1}", "\u0000", "💥", "__proto__", "{\"__proto__\":{\"a\":1}}", "x".repeat(5000)];
    let validos = 0;
    for (let i = 0; i < 5000; i++) {
      let h: string;
      const r = rnd();
      if (r < 0.2) h = lixo[Math.floor(rnd() * lixo.length)];
      else if (r < 0.6) {
        const a = base.split("");
        for (let k = 0, n = 1 + Math.floor(rnd() * 4); k < n; k++) a[Math.floor(rnd() * a.length)] = String.fromCharCode(32 + Math.floor(rnd() * 95));
        h = a.join("");
      } else if (r < 0.8) h = base.slice(0, Math.floor(rnd() * base.length));
      else h = JSON.stringify({ k: { openrouter: "CHAVE-valida-123" }, m: Array.from({ length: Math.floor(rnd() * 9) }, () => [PROVS[Math.floor(rnd() * 5)] ?? "evil", `x/ok-${Math.floor(rnd() * 3)}`]), s: Math.floor(rnd() * 3), d: rnd() < 0.5 ? 1 : "sim" });
      let out: ReturnType<typeof conselhoDosCabecalhos>;
      try {
        out = conselhoDosCabecalhos(new Headers(h.length < 8000 && /^[\x20-\x7e]*$/.test(h) ? { [H_CONSELHO]: h } : {}));
      } catch (e) {
        throw new Error(`lançou para ${JSON.stringify(h).slice(0, 80)}: ${e}`);
      }
      if (out && out !== "invalido") {
        validos++;
        expect(out.vozes.length).toBeGreaterThan(0);
        expect(out.vozes.length).toBeLessThanOrEqual(6);
        expect(out.vozes).toContain(out.juiz);
        for (const v of out.vozes) {
          expect(Object.values(PROVEDORES).map((p) => p.base)).toContain(v.cfg.base);
          expect(v.key).toMatch(/^[\x21-\x7e]{8,200}$/);
          expect(v.cfg.model).toMatch(/^[A-Za-z0-9@._:/-]{1,80}$/);
        }
      }
    }
    expect(validos).toBeGreaterThan(0);
  });
});

/* -------------------------------------------------------------------------- 2. leitura de fluxo: cortes */
describe("simulação: leitura do fluxo SSE cortado em pedaços aleatórios (2000 casos)", () => {
  it("o texto e o raciocínio saem iguais, não importa onde o fluxo é cortado (inclusive no meio de um caractere)", async () => {
    const rnd = prng(2);
    const enc = new TextEncoder();
    const ler = async (partes: Uint8Array[]) => {
      const fluxo = new ReadableStream<Uint8Array>({ start(c) { for (const p of partes) c.enqueue(p); c.close(); } });
      let d = "";
      let r = "";
      for await (const p of lerSse(fluxo)) (p.k === "d" ? (d += p.s) : (r += p.s));
      return { d, r };
    };
    for (let i = 0; i < 2000; i++) {
      const nd = 1 + Math.floor(rnd() * 8);
      const linhas: string[] = [];
      for (let k = 0; k < nd; k++) {
        const t = ["Olá ", "ção", "👍", "a\nb", "<think>", "pensando", "</think>", "x", "ç ã é"][Math.floor(rnd() * 9)];
        linhas.push(`data: ${JSON.stringify({ choices: [{ delta: rnd() < 0.25 ? { reasoning_content: t } : { content: t } }] })}`);
        if (rnd() < 0.2) linhas.push(": ping");
      }
      linhas.push("data: [DONE]");
      const bytes = enc.encode(linhas.join("\n\n") + "\n\n");
      const cortes = new Set<number>();
      for (let k = 0, n = Math.floor(rnd() * 8); k < n; k++) cortes.add(1 + Math.floor(rnd() * (bytes.length - 1)));
      const pontos = [0, ...[...cortes].sort((a, b) => a - b), bytes.length];
      const partes = pontos.slice(0, -1).map((p, k) => bytes.slice(p, pontos[k + 1]));
      expect(await ler(partes)).toEqual(await ler([bytes]));
    }
  });
});

/* -------------------------------------------------------------------------- 3. orquestração direta */
describe("simulação: vozes em paralelo e debate (3000 cenários)", () => {
  it("só responde quem funciona, as chaves vão só ao provedor certo e o debate nunca perde uma resposta", async () => {
    const rnd = prng(3);
    let comDebate = 0;
    for (let i = 0; i < 3000; i++) {
      const cen = sorteio(rnd, true);
      const chamadas = simula();
      const c = servidor(cen);
      const ctrl = new AbortController();
      const r1 = await reunirVozes(c, msgs, ctrl.signal, 100, undefined, 8);
      const esperadosOk = cen.membros.filter((m) => OKS.includes(comp(m.m))).length;
      expect(r1.respostas.length, JSON.stringify(cen.membros.map((m) => m.m))).toBe(esperadosOk);
      expect(r1.erros.length).toBe(cen.membros.length - esperadosOk);
      expect(chamadas.length).toBe(cen.membros.length);
      for (const r of r1.respostas) {
        expect(r.texto.length).toBeGreaterThan(0);
        expect(r.texto.length).toBeLessThanOrEqual(3000);
      }
      if (r1.respostas.some((r) => r.juiz)) expect(r1.respostas[0].juiz).toBe(true); // o juiz vem primeiro
      for (const ch of chamadas) {
        const prov = hostDe(ch.url)!;
        expect(ch.auth).toBe(`Bearer ${cen.membros.find((m) => m.p === prov)!.chave}`); // a chave do provedor, nunca de outro
        expect(ch.prompt).not.toContain("CHAVE-"); // a chave não entra no conteúdo enviado
      }
      if (cen.debate && r1.respostas.length > 1) {
        comDebate++;
        const antes = r1.respostas.map((r) => ({ idx: r.idx, texto: r.texto }));
        const r2 = await debaterVozes(c, msgs, r1.respostas, ctrl.signal, 100, undefined, 8);
        expect(r2.length).toBe(antes.length);
        r2.forEach((r, k) => {
          expect(r.idx).toBe(antes[k].idx);
          expect(r.texto.length).toBeGreaterThan(0);
          const flaky = comp(cen.membros[r.idx].m) === "flaky";
          if (flaky) expect(r.texto).toBe(antes[k].texto); // falhou na 2ª rodada: mantém a anterior
          else expect(r.texto).toMatch(/^(revisao|x{1,3000})/);
        });
      } else {
        // sem debate nada muda
        expect(await debaterVozes(c, msgs, r1.respostas.slice(0, 1), ctrl.signal, 100, undefined, 8)).toEqual(r1.respostas.slice(0, 1));
      }
    }
    expect(comDebate).toBeGreaterThan(300);
  }, 120_000);
});

describe("quórum: um modelo travado não segura o conselho", () => {
  const cen = (ms: string[]): Cenario => ({ membros: ms.map((m, i) => ({ p: PROVS[i % 4], m: `x/${m}-${i}`, chave: `CHAVE-${PROVS[i % 4]}-segredo-12` })), juiz: 0, sempre: true, debate: false });
  it("com metade respondida, os lentos têm só a graça e o conselho segue sem esperar o prazo", async () => {
    simula();
    const t0 = Date.now();
    const r = await reunirVozes(servidor(cen(["ok", "ok", "lento", "lento"])), msgs, new AbortController().signal, 100, undefined, 20_000, 30);
    expect(r.respostas).toHaveLength(2);
    expect(r.erros).toHaveLength(2);
    expect(Date.now() - t0).toBeLessThan(2000);
  });
  it("se todos respondem a graça nem chega a contar; se ninguém responde vale o prazo", async () => {
    simula();
    expect((await reunirVozes(servidor(cen(["ok", "ok", "ok"])), msgs, new AbortController().signal, 100, undefined, 1000, 5)).respostas).toHaveLength(3);
    const t0 = Date.now();
    const r = await reunirVozes(servidor(cen(["lento", "lento"])), msgs, new AbortController().signal, 100, undefined, 40, 5);
    expect(r.respostas).toHaveLength(0);
    expect(Date.now() - t0).toBeGreaterThanOrEqual(35);
  });
  it("um conselho de 3 com 1 resposta ainda espera o prazo (quórum é 2)", async () => {
    simula();
    const r = await reunirVozes(servidor(cen(["ok", "e401", "lento"])), msgs, new AbortController().signal, 100, undefined, 60, 5);
    expect(r.respostas).toHaveLength(1);
  });
});

/* -------------------------------------------------------------------------- 4. rotas completas */
let ip = 0;
const proximoIp = () => `10.${(ip >> 16) & 255}.${(ip >> 8) & 255}.${++ip & 255 || 1}`;
async function carrega(rota: string): Promise<{ POST: (r: Request) => Promise<Response> }> {
  vi.resetModules();
  vi.stubEnv("MAXIMUS_TRUST_PROXY", "1");
  vi.stubEnv("AI_GATEWAY_API_KEY", "");
  vi.stubEnv("MAXIMUS_RATE_IP", "1000000");
  vi.stubEnv("MAXIMUS_RATE_GLOBAL", "1000000");
  return import(rota);
}
const FACIL = ["oi, tudo bem", "bom dia", "ok", "valeu"];
const DIFICIL = ["por que o céu é azul? explique", "compare duas estratégias de estudo para a prova", "como planejar minha semana com pouco tempo"];

describe("simulação: conversa completa pelo servidor (1200 cenários)", () => {
  it("rota em fluxo: sempre um único evento fim, no fim; texto válido; chaves nunca saem; chamadas dentro do teto", async () => {
    const rnd = prng(4);
    const rota = await carrega("@/app/api/chat/stream/route");
    let llm = 0, local = 0, comAviso = 0;
    for (let i = 0; i < 900; i++) {
      const cen = sorteio(rnd, false);
      const chamadas = simula();
      const pergunta = (rnd() < 0.7 ? DIFICIL : FACIL)[Math.floor(rnd() * 3)] ?? "oi";
      const res = await rota.POST(new Request("http://localhost/api/chat/stream", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": proximoIp(), ...cabecalho(cen) }, body: JSON.stringify({ mode: "jarvis", messages: [{ role: "user", content: pergunta }] }) }));
      expect(res.status).toBe(200);
      const bruto = await res.text();
      expect(vazaChave(cen, bruto)).toBe(false);
      for (const ch of chamadas) expect(ch.auth).toBe(`Bearer ${cen.membros.find((m) => m.p === hostDe(ch.url))!.chave}`);
      const ev = bruto.split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);
      expect(ev.filter((e) => e.t === "fim")).toHaveLength(1);
      const fim = ev[ev.length - 1];
      expect(fim.t).toBe("fim");
      expect(typeof fim.text).toBe("string");
      expect((fim.text as string).length).toBeGreaterThan(0);
      expect((fim.text as string).length).toBeLessThanOrEqual(4000);
      expect(["llm", "local"]).toContain(fim.source);
      const N = cen.membros.length;
      const O = cen.membros.filter((m) => OKS.includes(comp(m.m))).length;
      const reuniu = N > 1 && (cen.sempre || /por ?que|compar|como/i.test(pergunta));
      expect(chamadas.length).toBeLessThanOrEqual(3 * N + 1); // vozes + debate + juízes de reserva (até N tentativas de síntese)
      if (reuniu) {
        expect(ev.filter((e) => e.t === "v").length).toBeGreaterThanOrEqual(O); // cada voz que respondeu aparece
        expect(fim.source).toBe(O ? "llm" : "local");
        if (O && O < N) expect(fim.aviso).toBe(`${O} de ${N} IAs do conselho responderam.`);
        if (!O) expect(String(fim.aviso)).toMatch(/provedor|chave|limite|modelo|Não consegui/);
        const juiz = cen.membros[cen.juiz];
        if (O > 1 && ["ok", "big"].includes(comp(juiz.m))) expect(fim.text).toBe("FINAL");
        if (cen.debate && O > 1) expect(chamadas.filter((c) => c.prompt.includes("RESPOSTAS DOS OUTROS")).length).toBe(O);
        if (!cen.debate) expect(chamadas.some((c) => c.prompt.includes("RESPOSTAS DOS OUTROS"))).toBe(false);
      } else {
        expect(ev.some((e) => e.t === "v")).toBe(false);
        // só o juiz fala; se ele cair, o fallback chama a próxima voz (uma por vez, até alguém responder)
        if (["ok", "big"].includes(comp(cen.membros[cen.juiz].m))) expect(new Set(chamadas.map((c) => c.modelo)).size).toBeLessThanOrEqual(1);
        else expect(new Set(chamadas.map((c) => c.modelo)).size).toBeLessThanOrEqual(N);
      }
      fim.source === "llm" ? llm++ : local++;
      if (fim.aviso) comAviso++;
    }
    expect(llm).toBeGreaterThan(300);
    expect(local).toBeGreaterThan(20);
    expect(comAviso).toBeGreaterThan(50);
  }, 240_000);

  it("rota sem fluxo (agentes): sempre responde JSON válido, sem chave, com ou sem debate", async () => {
    const rnd = prng(5);
    const rota = await carrega("@/app/api/chat/route");
    for (let i = 0; i < 300; i++) {
      const cen = sorteio(rnd, false);
      const chamadas = simula();
      const res = await rota.POST(new Request("http://localhost/api/chat", { method: "POST", headers: { "content-type": "application/json", origin: "http://localhost", host: "localhost", "x-real-ip": proximoIp(), ...cabecalho(cen) }, body: JSON.stringify({ mode: "jarvis", messages: [{ role: "user", content: "por que o céu é azul? explique" }] }) }));
      expect(res.status).toBe(200);
      const bruto = await res.text();
      expect(vazaChave(cen, bruto)).toBe(false);
      const j = JSON.parse(bruto) as { text: string; source: string };
      expect(j.text.length).toBeGreaterThan(0);
      expect(j.text.length).toBeLessThanOrEqual(4000);
      const N = cen.membros.length;
      const O = cen.membros.filter((m) => OKS.includes(comp(m.m))).length;
      if (N > 1) expect(j.source).toBe(O ? "llm" : "local");
      expect(chamadas.length).toBeLessThanOrEqual(3 * N + 2);
    }
  }, 120_000);
});
