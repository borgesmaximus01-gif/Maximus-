import { think } from "./brain";
import type { Ouvintes, RespostaChat, Troca } from "./chatclient";
import { conversarNoNavegador, instrucao } from "./chatlocal";
import { lerLocal } from "./llmlocal";
import { MOTORES, conversarNoMotor, escolherMotor, sondarTodos, type ConfigMotor, type MotorId, type Sondagem } from "./motores/motores";
import { ChatRequestSchema, sanitizeRequest } from "./security";

/**
 * Conversa com o motor de IA que roda no computador do dono (Ollama, llama.cpp, vLLM, SGLang), com fallback explícito pela ordem escolhida:
 * motor 1 → motor 2 → … → modelo do navegador (WebLLM) → cérebro local sem IA. Cada queda é registrada em `trocas` e avisada; nunca é silenciosa.
 * Mesmas regras de entrada do servidor: validação estrita, crise/injeção e contas exatas passam antes pelo cérebro local.
 */
const nomeDe = (id: string) => MOTORES.find((m) => m.id === id)?.nome ?? id;

export async function conversarNoMotorLocal(payload: unknown, cfg: ConfigMotor, on: Ouvintes, signal?: AbortSignal, deps: { sondar?: () => Promise<Sondagem[]>; conversar?: typeof conversarNoMotor } = {}): Promise<RespostaChat> {
  const parsed = ChatRequestSchema.safeParse(payload);
  if (!parsed.success) throw new Error("requisição inválida");
  const body = sanitizeRequest(parsed.data);
  if (body.messages.length === 0 || body.messages[body.messages.length - 1].role !== "user") throw new Error("última mensagem deve ser do usuário");
  const local = think(body);
  if (local.flag || local.exato) return { text: local.text, source: "local", ...(local.flag ? { flag: local.flag } : {}), profilePatch: local.profilePatch };

  const msgs = [{ role: "system" as const, content: instrucao(body.mode, body.profile ?? {}, body.agora) }, ...body.messages.slice(-8)];
  const sond = await (deps.sondar ?? (() => sondarTodos()))();
  const trocas: Troca[] = [];
  let restante = { ...cfg, ordem: [...cfg.ordem] };
  let ultimo: string | null = null;
  for (let tentativa = 0; tentativa < cfg.ordem.length; tentativa++) {
    const escolha = escolherMotor(restante, sond, !!lerLocal());
    if (!escolha) break;
    for (const s of escolha.saltados) if (!trocas.some((t) => t.de === nomeDe(s.motor))) trocas.push({ de: nomeDe(s.motor), para: "próximo da lista", motivo: s.porque });
    if (escolha.motor === "webllm") {
      const w = lerLocal();
      if (!w) break;
      const r = await conversarNoNavegador(payload, w, on, signal);
      return { ...r, trocas: [...trocas, ...(r.trocas ?? [])], ...(r.source === "llm" ? { modelos: [`webllm · ${w.modelo}`], tarefa: "geral" } : {}) };
    }
    let texto = "";
    try {
      texto = await (deps.conversar ?? conversarNoMotor)(escolha.motor as MotorId, escolha.modelo!, msgs, (d) => on.resposta?.((texto += d, texto)), signal);
      if (!texto.trim()) throw new Error("respondeu vazio");
      return { text: texto.slice(0, 4000), source: "llm", modelos: [`${escolha.motor} · ${escolha.modelo}`], tarefa: "geral", trocas, profilePatch: local.profilePatch };
    } catch (e) {
      if (signal?.aborted) throw e;
      ultimo = e instanceof Error ? e.message.slice(0, 120) : "falhou";
      trocas.push({ de: `${nomeDe(escolha.motor)} · ${escolha.modelo}`, para: "próximo da lista", motivo: ultimo });
      restante = { ...restante, ordem: restante.ordem.filter((x) => x !== escolha.motor) };
      on.troca?.(trocas[trocas.length - 1]);
    }
  }
  return { text: local.text, source: "local", trocas, aviso: `Nenhum motor local respondeu${ultimo ? ` (${ultimo})` : ""}. Veja Conexões → Motores locais.`, profilePatch: local.profilePatch };
}
