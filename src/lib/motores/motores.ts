import { z } from "../zod";

/**
 * Motores de inferência que o dono pode ter no próprio computador: Ollama, llama.cpp (llama-server), vLLM e SGLang.
 * Os quatro expõem uma API compatível com a da OpenAI em localhost. O navegador do dono fala direto com eles: a conversa não passa pelo servidor do Maximus.
 * Só endereços locais (localhost/127.0.0.1) nas portas padrão; nada de URL livre, para o navegador não virar ponte para outros hosts.
 * Limite honesto: o navegador precisa ser autorizado pelo motor (CORS). No Ollama: OLLAMA_ORIGINS; no llama.cpp: --api-key/--cors; vLLM: --allowed-origins.
 */
export type MotorId = "ollama" | "llamacpp" | "vllm" | "sglang";
export const MOTORES: { id: MotorId; nome: string; porta: number; modelos: "ollama" | "openai"; ajuda: string }[] = [
  { id: "ollama", nome: "Ollama", porta: 11434, modelos: "ollama", ajuda: "Instale o Ollama, rode `ollama pull llama3.2` e inicie com OLLAMA_ORIGINS=* (ou o endereço deste site)." },
  { id: "llamacpp", nome: "llama.cpp (llama-server)", porta: 8080, modelos: "openai", ajuda: "Rode `llama-server -m modelo.gguf --port 8080` com CORS liberado para este site." },
  { id: "vllm", nome: "vLLM", porta: 8000, modelos: "openai", ajuda: "Rode `vllm serve <modelo> --allowed-origins '[\"*\"]'` (precisa de GPU)." },
  { id: "sglang", nome: "SGLang", porta: 30000, modelos: "openai", ajuda: "Rode `python -m sglang.launch_server --model-path <modelo> --port 30000` (precisa de GPU)." },
];
export const baseDe = (id: MotorId) => `http://127.0.0.1:${MOTORES.find((m) => m.id === id)!.porta}`;

export type Sondagem = { id: MotorId; disponivel: boolean; modelos: string[]; ms: number | null; erro?: string };
type Buscar = (url: string, init?: { signal?: AbortSignal }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export async function sondar(id: MotorId, buscar: Buscar = (u, i) => fetch(u, i), prazoMs = 1500): Promise<Sondagem> {
  const m = MOTORES.find((x) => x.id === id)!;
  const t0 = Date.now();
  try {
    const r = await buscar(`${baseDe(id)}${m.modelos === "ollama" ? "/api/tags" : "/v1/models"}`, { signal: AbortSignal.timeout(prazoMs) });
    if (!r.ok) return { id, disponivel: false, modelos: [], ms: null, erro: `respondeu ${r.status}` };
    const j = (await r.json()) as { models?: { name?: string }[]; data?: { id?: string }[] };
    const nomes = (m.modelos === "ollama" ? j.models?.map((x) => x.name) : j.data?.map((x) => x.id)) ?? [];
    return { id, disponivel: true, modelos: nomes.filter((x): x is string => typeof x === "string").slice(0, 50), ms: Date.now() - t0 };
  } catch (e) {
    return { id, disponivel: false, modelos: [], ms: null, erro: e instanceof Error && e.name === "TimeoutError" ? "não respondeu" : "não encontrado (não está rodando, ou o navegador não foi autorizado)" };
  }
}
export const sondarTodos = (buscar?: Buscar) => Promise.all(MOTORES.map((m) => sondar(m.id, buscar)));

/* ---------------------------------------------------------------- configuração e escolha */
export const ConfigMotor = z.object({
  /** ordem de preferência; "webllm" é o modelo que roda dentro do navegador */
  ordem: z.array(z.enum(["ollama", "llamacpp", "vllm", "sglang", "webllm"])).max(5),
  modelos: z.record(z.string(), z.string().max(120)),
}).strict();
export type ConfigMotor = z.infer<typeof ConfigMotor>;
export const CHAVE_MOTOR = "maximus.motores.v1";
export function lerMotor(a: Pick<Storage, "getItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage): ConfigMotor | null {
  try { const p = ConfigMotor.safeParse(JSON.parse(a?.getItem(CHAVE_MOTOR) ?? "null")); return p.success && p.data.ordem.length ? p.data : null; } catch { return null; }
}
export function gravarMotor(c: ConfigMotor | null, a: Pick<Storage, "setItem" | "removeItem"> | undefined = typeof localStorage === "undefined" ? undefined : localStorage) {
  try { if (c && c.ordem.length) a?.setItem(CHAVE_MOTOR, JSON.stringify(c)); else a?.removeItem(CHAVE_MOTOR); } catch { /* sem armazenamento */ }
}

export type Escolha = { motor: MotorId | "webllm"; modelo: string | null; fallback: boolean; saltados: { motor: string; porque: string }[] } | null;
/** Primeiro motor da ordem que está disponível (e tem o modelo escolhido, ou algum modelo). `webllm` entra se o navegador o tiver ligado. */
export function escolherMotor(c: ConfigMotor | null, sond: Sondagem[], webllmLigado: boolean): Escolha {
  if (!c) return null;
  const saltados: { motor: string; porque: string }[] = [];
  for (const [i, id] of c.ordem.entries()) {
    if (id === "webllm") { if (webllmLigado) return { motor: "webllm", modelo: null, fallback: i > 0, saltados }; saltados.push({ motor: id, porque: "o modelo do navegador não está ligado" }); continue; }
    const s = sond.find((x) => x.id === id);
    if (!s?.disponivel) { saltados.push({ motor: id, porque: s?.erro ?? "não sondado" }); continue; }
    const quer = c.modelos[id];
    const modelo = quer && s.modelos.includes(quer) ? quer : quer ? null : s.modelos[0] ?? null;
    if (!modelo) { saltados.push({ motor: id, porque: quer ? `o modelo «${quer}» não está instalado nele` : "nenhum modelo carregado" }); continue; }
    return { motor: id, modelo, fallback: i > 0, saltados };
  }
  return null;
}

/* ---------------------------------------------------------------- conversa (API compatível com OpenAI, streaming) */
export type Msg = { role: "system" | "user" | "assistant"; content: string };
export async function conversarNoMotor(id: MotorId, modelo: string, mensagens: Msg[], aoReceber: (delta: string) => void, sinal?: AbortSignal, buscar: (u: string, i: RequestInit) => Promise<Response> = (u, i) => fetch(u, i)): Promise<string> {
  const r = await buscar(`${baseDe(id)}/v1/chat/completions`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: modelo, messages: mensagens, stream: true, max_tokens: 1200 }), signal: sinal });
  if (!r.ok || !r.body) throw new Error(`O motor respondeu ${r.status}.`);
  const rd = r.body.getReader();
  const dec = new TextDecoder();
  let resto = "";
  let texto = "";
  for (;;) {
    const { done, value } = await rd.read();
    if (done) break;
    resto += dec.decode(value, { stream: true });
    let i: number;
    while ((i = resto.indexOf("\n")) >= 0) {
      const l = resto.slice(0, i).trim();
      resto = resto.slice(i + 1);
      if (!l.startsWith("data:")) continue;
      const d = l.slice(5).trim();
      if (d === "[DONE]") continue;
      try {
        const delta = (JSON.parse(d) as { choices?: { delta?: { content?: string } }[] }).choices?.[0]?.delta?.content;
        if (delta) { texto += delta; aoReceber(delta); }
      } catch { /* linha incompleta ou de controle */ }
    }
  }
  return texto;
}

/* ---------------------------------------------------------------- medição de desempenho */
export type Medida = { motor: MotorId; modelo: string; ok: boolean; msPrimeiro: number | null; msTotal: number | null; tokSaidaEst: number; tokPorSeg: number | null; quando: number; erro?: string };
const PROMPT_MEDIDA: Msg[] = [{ role: "user", content: "Conte de 1 a 20 separando por vírgulas, sem mais nada." }];
/** Mede de verdade: manda o mesmo pedido curto e cronometra o primeiro pedaço e o total. Tokens por segundo são ESTIMADOS (caracteres ÷ 3,6). */
export async function medirMotor(id: MotorId, modelo: string, conversar: typeof conversarNoMotor = conversarNoMotor, agora: () => number = () => performance.now()): Promise<Medida> {
  const t0 = agora();
  let primeiro: number | null = null;
  try {
    const t = await conversar(id, modelo, PROMPT_MEDIDA, () => { primeiro ??= agora() - t0; });
    const total = agora() - t0;
    const tok = Math.max(1, Math.ceil(t.length / 3.6));
    return { motor: id, modelo, ok: t.trim().length > 0, msPrimeiro: primeiro === null ? null : Math.round(primeiro), msTotal: Math.round(total), tokSaidaEst: tok, tokPorSeg: total > 0 ? Math.round((tok / (total / 1000)) * 10) / 10 : null, quando: Date.now() };
  } catch (e) {
    return { motor: id, modelo, ok: false, msPrimeiro: null, msTotal: null, tokSaidaEst: 0, tokPorSeg: null, quando: Date.now(), erro: e instanceof Error ? e.message.slice(0, 100) : "falhou" };
  }
}
/** Ordena as medidas: quem respondeu vem antes; entre eles, o mais rápido em tokens por segundo. */
export const ranquear = (m: Medida[]) => [...m].sort((a, b) => Number(b.ok) - Number(a.ok) || (b.tokPorSeg ?? 0) - (a.tokPorSeg ?? 0));
