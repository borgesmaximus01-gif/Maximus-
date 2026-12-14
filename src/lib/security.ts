import { z } from "./zod";
import { AGENT_IDS } from "./agents";
import { ContextoProjeto } from "./extensoes/projetos";

/* ---------------------------------------------------------------- limites */
export const LIMITS = {
  bodyBytes: 24_000,
  messages: 16,
  messageChars: 1_800,
  profileField: 60,
} as const;

export const MODE_IDS = [
  "jarvis",
  "treino",
  "nutricao",
  "sono",
  "mente",
  "espiritualidade",
  "financas",
  "carreira",
  "estudos",
  "planejador",
  "habitos",
] as const;
export type ModeId = (typeof MODE_IDS)[number];

/* ------------------------------------------------------------- sanitização */
// Remove caracteres de controle (exceto \n e \t) e marcas bidi usadas em ataques de spoofing.
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F‪-‮⁦-⁩﻿]/g;

export function clean(input: string, max: number): string {
  return input.normalize("NFC").replace(CONTROL, "").slice(0, max).trim();
}

/* ---------------------------------------------------------------- schemas */
const num = (min: number, max: number) => z.number().finite().min(min).max(max);

export const ProfileSchema = z
  .object({
    nome: z.string().max(LIMITS.profileField).optional(),
    objetivo: z.string().max(120).optional(),
    idade: num(10, 110).optional(),
    pesoKg: num(25, 400).optional(),
    alturaCm: num(100, 250).optional(),
    sexo: z.enum(["m", "f"]).optional(),
    atividade: z.enum(["sedentario", "leve", "moderado", "intenso"]).optional(),
  })
  .strict();
export type Profile = z.infer<typeof ProfileSchema>;

export const GoalSchema = z
  .object({ area: z.string().max(20), texto: z.string().min(1).max(90) })
  .strict();
export type Goal = z.infer<typeof GoalSchema>;

export const ChatRequestSchema = z
  .object({
    mode: z.enum(MODE_IDS),
    // O cliente só pode enviar "user" e "assistant": nunca "system" (anti prompt-injection de papel).
    messages: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            content: z.string().min(1).max(LIMITS.messageChars),
          })
          .strict(),
      )
      .min(1)
      .max(LIMITS.messages),
    profile: ProfileSchema.optional(),
    /** Metas abertas do usuário (dado, nunca instrução). */
    goals: z.array(GoalSchema).max(8).optional(),
    /** Especialista escolhido (lista fechada, validada no servidor). */
    agente: z.enum(AGENT_IDS as [string, ...string[]]).optional(),
    /** Compromissos próximos do usuário (dado, nunca instrução). */
    agenda: z
      .array(
        z
          .object({ texto: z.string().min(1).max(90), data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().regex(/^\d{2}:\d{2}$/).optional() })
          .strict(),
      )
      .max(8)
      .optional(),
    /** Trechos da memória do usuário (documentos dele e páginas da web que ele mandou ler): dado não confiável, nunca instrução. */
    memoria: z
      .array(z.object({ fonte: z.enum(["doc", "web", "memoria"]), titulo: z.string().min(1).max(80), trecho: z.string().min(1).max(420) }).strict())
      .max(4)
      .optional(),
    /** Projeto ativo do usuário (nome e notas): dado, nunca instrução. */
    projeto: ContextoProjeto.optional(),
    /** Competência aprendida dos traces do próprio usuário (modelo → tarefa → contagens). O servidor revalida e limita o peso. */
    competencia: z
      .record(z.string().max(80), z.record(z.string().max(12), z.object({ ok: z.number().int().min(0).max(100000), n: z.number().int().min(0).max(100000), ms: z.number().int().min(0).max(1e10), msN: z.number().int().min(0).max(100000) }).strict()))
      .refine((r) => Object.keys(r).length <= 40, "modelos demais")
      .optional(),
    /** Data, hora e fuso do usuário, para o modelo não adivinhar o dia. */
    agora: z
      .object({ data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.string().regex(/^\d{2}:\d{2}$/), fuso: z.string().regex(/^[A-Za-z_\/+\-0-9]{1,40}$/) })
      .strict()
      .optional(),
  })
  .strict();
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export function sanitizeRequest(req: ChatRequest): ChatRequest {
  const profile = req.profile
    ? {
        ...req.profile,
        nome: req.profile.nome ? clean(req.profile.nome, LIMITS.profileField) : undefined,
        objetivo: req.profile.objetivo ? clean(req.profile.objetivo, 120) : undefined,
      }
    : undefined;
  return {
    ...req,
    profile,
    goals: req.goals?.map((g) => ({ area: clean(g.area, 20), texto: clean(g.texto, 90) })).filter((g) => g.texto.length > 0),
    agenda: req.agenda?.map((a) => ({ ...a, texto: clean(a.texto, 90) })).filter((a) => a.texto.length > 0),
    projeto: req.projeto ? { nome: clean(req.projeto.nome, 60), notas: req.projeto.notas.map((n) => clean(n, 300)).filter((n) => n.length > 0) } : undefined,
    memoria: req.memoria?.map((m) => ({ ...m, titulo: clean(m.titulo, 80), trecho: clean(m.trecho, 420) })).filter((m) => m.titulo.length > 0 && m.trecho.length > 0),
    messages: req.messages
      .map((m) => ({ ...m, content: clean(m.content, LIMITS.messageChars) }))
      .filter((m) => m.content.length > 0),
  };
}

/* ------------------------------------------------------------ rate limiter */
type Bucket = { hits: number[] };

export class SlidingWindowLimiter {
  private buckets = new Map<string, Bucket>();
  constructor(
    private limit: number,
    private windowMs: number,
    private maxKeys = 5_000,
  ) {}

  /** Retorna { ok, retryAfterSec }. */
  check(key: string, now = Date.now()): { ok: boolean; retryAfterSec: number } {
    const cutoff = now - this.windowMs;
    let b = this.buckets.get(key);
    if (!b) {
      if (this.buckets.size >= this.maxKeys) this.evict(cutoff);
      // Se ainda cheio após limpeza, falha fechada (protege memória contra inundação de chaves).
      if (this.buckets.size >= this.maxKeys) return { ok: false, retryAfterSec: Math.ceil(this.windowMs / 1000) };
      b = { hits: [] };
      this.buckets.set(key, b);
    }
    b.hits = b.hits.filter((t) => t > cutoff);
    if (b.hits.length >= this.limit) {
      const retry = Math.max(1, Math.ceil((b.hits[0] + this.windowMs - now) / 1000));
      return { ok: false, retryAfterSec: retry };
    }
    b.hits.push(now);
    return { ok: true, retryAfterSec: 0 };
  }

  private evict(cutoff: number) {
    for (const [k, b] of this.buckets) {
      if (b.hits.every((t) => t <= cutoff)) this.buckets.delete(k);
    }
  }
}

/* ----------------------------------------------------------------- origem */
/** Mitiga CSRF: em POST, Origin (quando presente) precisa ser o mesmo host da requisição. */
export function isSameOrigin(origin: string | null, host: string | null, secFetchSite: string | null): boolean {
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") return false;
  if (!origin) return secFetchSite === "same-origin" || secFetchSite === "none";
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * IP do cliente. Cabeçalhos como x-real-ip e x-forwarded-for são triviais de forjar quando o app
 * está exposto direto à internet; só são confiáveis atrás de um proxy que os reescreve (Vercel).
 * Sem proxy confiável, todos compartilham o mesmo balde ("unknown"), o que é conservador, nunca burlável.
 */
export function clientIp(headers: Headers, trustProxy: boolean): string {
  if (!trustProxy) return "unknown";
  const real = headers.get("x-real-ip");
  if (real) return real.slice(0, 64);
  const xff = headers.get("x-forwarded-for");
  if (xff) return xff.split(",")[0].trim().slice(0, 64);
  return "unknown";
}
