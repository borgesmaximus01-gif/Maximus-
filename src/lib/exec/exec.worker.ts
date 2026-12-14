/// <reference lib="webworker" />
import { Sandbox, type PyodideLike } from "./sandbox";
import { executarLinha } from "./terminal";

/**
 * Worker do ambiente isolado. Roda o Pyodide (Python em WebAssembly) servido do próprio site (/pyodide/), sem DOM, sem cookies e sem localStorage.
 * Depois de carregar, rede e armazenamento do navegador são removidos deste worker: o código executado não tem como sair.
 */
type Pedido = { id: number; op: "run" | "sh" | "ls" | "cat" | "write" | "rm" | "reset" | "vars" | "ping"; arg?: string; texto?: string };
let sb: Sandbox | null = null;
let carregando: Promise<Sandbox> | null = null;

async function iniciar(): Promise<Sandbox> {
  const url = new URL("/pyodide/pyodide.mjs", self.location.origin).href;
  const mod = (await import(/* webpackIgnore: true */ url)) as { loadPyodide: (o: { indexURL: string }) => Promise<PyodideLike> };
  const py = await mod.loadPyodide({ indexURL: new URL("/pyodide/", self.location.origin).href });
  const s = new Sandbox(py);
  // fecha as saídas: depois disto o Python não alcança rede nem armazenamento
  const g = self as unknown as Record<string, unknown>;
  for (const k of ["fetch", "XMLHttpRequest", "WebSocket", "EventSource", "indexedDB", "caches", "importScripts", "BroadcastChannel", "navigator"]) {
    try { Object.defineProperty(g, k, { value: undefined, configurable: false, writable: false }); } catch { /* algumas não aceitam */ }
  }
  return s;
}

self.onmessage = async (e: MessageEvent<Pedido>) => {
  const p = e.data;
  const responder = (d: unknown) => (self as unknown as Worker).postMessage({ id: p.id, ...(d as object) });
  try {
    if (p.op === "ping") return responder({ ok: true, pronto: !!sb });
    sb ??= await (carregando ??= iniciar());
    switch (p.op) {
      case "run": return responder({ ok: true, r: await sb.executar(p.arg ?? "") });
      case "sh": return responder({ ok: true, r: await executarLinha(sb, p.arg ?? ""), cwd: sb.cwd });
      case "ls": return responder({ ok: true, r: sb.listar(p.arg || ".") });
      case "cat": return responder({ ok: true, r: sb.ler(p.arg ?? "") });
      case "write": sb.escreverArquivo(p.arg ?? "", p.texto ?? ""); return responder({ ok: true });
      case "rm": sb.apagar(p.arg ?? "", true); return responder({ ok: true });
      case "vars": return responder({ ok: true, r: sb.variaveis() });
      case "reset": await sb.reiniciar(); return responder({ ok: true });
    }
  } catch (err) {
    responder({ ok: false, erro: err instanceof Error ? err.message.slice(0, 600) : "falha" });
  }
};
export {};
