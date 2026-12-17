import { z } from "./zod";

/**
 * Cliente do motor local (motor/maximus_motor.py): roda NO computador do usuário, em 127.0.0.1:47810.
 * É ele que fala com modelos locais (Ollama, LM Studio, OpenJarvis) e com DSPy, sem passar pelo servidor do site.
 * O token do pareamento fica só neste navegador (`maximus.motor.v1`), fora do backup e do cofre.
 */
export const PORTA_MOTOR = 47810;
const CHAVE_LS = "maximus.motor.v1";
const Cred = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{32,128}$/), porta: z.number().int().min(1024).max(65535) }).strict();
export type CredMotor = z.infer<typeof Cred>;

export function lerCredMotor(): CredMotor | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const p = Cred.safeParse(JSON.parse(localStorage.getItem(CHAVE_LS) ?? "null"));
    return p.success ? p.data : null;
  } catch {
    return null;
  }
}
export const salvarCredMotor = (c: CredMotor) => {
  const p = Cred.safeParse(c);
  if (p.success) localStorage.setItem(CHAVE_LS, JSON.stringify(p.data));
  return p.success;
};
export const esquecerMotor = () => localStorage.removeItem(CHAVE_LS);

const Saude = z.object({
  versao: z.string(),
  provedores: z.record(z.string(), z.object({ chave: z.boolean().optional(), alcancavel: z.boolean().optional(), modelos: z.array(z.string()).optional() }).passthrough()),
  openjarvis: z.object({ instalado: z.boolean(), versao: z.string().optional(), licenca: z.string().optional() }).passthrough(),
  dspy: z.object({ instalado: z.boolean(), versao: z.string().optional() }).passthrough(),
});
export type SaudeMotor = z.infer<typeof Saude>;
const Teste = z.object({ prov: z.string(), modelo: z.string(), estado: z.enum(["ok", "falhou"]), ms: z.number().optional(), acertou: z.boolean().optional(), status: z.number().optional(), motivo: z.string().optional() });
export type TesteMotor = z.infer<typeof Teste>;

async function chamar(c: CredMotor, caminho: string, corpo?: unknown): Promise<unknown> {
  const r = await fetch(`http://127.0.0.1:${c.porta}${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { "x-maximus-motor": c.token, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(corpo === undefined ? {} : { body: JSON.stringify(corpo) }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!r.ok) throw new Error(r.status === 401 ? "Token do motor recusado." : `O motor respondeu ${r.status}.`);
  return r.json();
}

/** O que o motor tem de fato neste computador (chaves presentes, motores locais alcançáveis, OpenJarvis, DSPy). */
export async function saudeMotor(c: CredMotor): Promise<SaudeMotor> {
  const p = Saude.safeParse(await chamar(c, "/saude"));
  if (!p.success) throw new Error("Resposta do motor fora do formato.");
  return p.data;
}
/** Inferência real de teste num modelo: o motor carrega, pergunta, mede e confere a resposta. */
export async function testarNoMotor(c: CredMotor, prov: string, modelo: string): Promise<TesteMotor> {
  const p = Teste.safeParse(await chamar(c, "/testar", { prov, modelo }));
  if (!p.success) throw new Error("Resposta do motor fora do formato.");
  return p.data;
}
