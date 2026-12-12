import { lerConexoes } from "./conexoes";

/**
 * Cliente da Ponte do MAXIMUS (ponte/maximus_ponte.py), que roda no SEU computador em 127.0.0.1.
 * O site fala com ela pelo token de pareamento; o que é sensível a ponte pergunta no teclado do PC.
 */
export const PORTA_PONTE = 47800;
export type EstadoPC = { nome: string; sistema: string; versao: string; total: boolean; apps: string[]; comandos: string[]; pastas: string[] };
export type AcaoPC =
  | { acao: "abrir_url"; url: string }
  | { acao: "abrir_app"; nome: string }
  | { acao: "midia"; tecla: "tocar_pausar" | "proxima" | "anterior" | "volume_mais" | "volume_menos" | "mudo" }
  | { acao: "bloquear" | "suspender" | "desligar" }
  | { acao: "comando"; nome: string }
  | { acao: "executar"; linha: string }
  | { acao: "listar"; pasta: string; caminho?: string }
  | { acao: "ler"; pasta: string; caminho: string }
  | { acao: "acordar"; mac: string };

const lista = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === "string").map((s) => s.slice(0, 60)).slice(0, 100) : []);

async function chamar(caminho: string, corpo?: AcaoPC, cred = lerConexoes().pc): Promise<unknown> {
  if (!cred) throw new Error("Seu PC não está pareado.");
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), corpo?.acao === "executar" || corpo?.acao === "comando" || corpo?.acao === "desligar" || corpo?.acao === "suspender" ? 70_000 : 8_000);
  try {
    const r = await fetch(`http://127.0.0.1:${cred.porta}${caminho}`, {
      method: corpo ? "POST" : "GET",
      headers: { Authorization: `Bearer ${cred.token}`, ...(corpo ? { "Content-Type": "application/json" } : {}) },
      body: corpo ? JSON.stringify(corpo) : undefined,
      signal: ctrl.signal,
      credentials: "omit",
    });
    const j = (await r.json().catch(() => ({}))) as { erro?: unknown };
    if (!r.ok) throw new Error(typeof j.erro === "string" ? j.erro.slice(0, 200) : `A ponte respondeu ${r.status}.`);
    return j;
  } catch (e) {
    if (e instanceof TypeError || (e as Error).name === "AbortError") throw new Error("Não achei a ponte. Ela está rodando no PC? (python maximus_ponte.py)");
    throw e;
  } finally {
    clearTimeout(t);
  }
}

export async function estadoPC(cred?: { token: string; porta: number }): Promise<EstadoPC> {
  const j = (await chamar("/estado", undefined, cred ?? lerConexoes().pc)) as Record<string, unknown>;
  return { nome: String(j.nome ?? "").slice(0, 60), sistema: String(j.sistema ?? "").slice(0, 20), versao: String(j.versao ?? "").slice(0, 10), total: j.total === true, apps: lista(j.apps), comandos: lista(j.comandos), pastas: lista(j.pastas) };
}

export async function acaoPC(a: AcaoPC): Promise<{ texto: string; itens?: { nome: string; pasta: boolean; tamanho: number }[] }> {
  const j = (await chamar("/acao", a)) as { texto?: unknown; itens?: unknown };
  const itens = Array.isArray(j.itens)
    ? j.itens.slice(0, 200).map((x) => {
        const o = x as { nome?: unknown; pasta?: unknown; tamanho?: unknown };
        return { nome: String(o.nome ?? "").slice(0, 200), pasta: o.pasta === true, tamanho: Number(o.tamanho) || 0 };
      })
    : undefined;
  return { texto: typeof j.texto === "string" ? j.texto.slice(0, 20_000) : "", itens };
}
