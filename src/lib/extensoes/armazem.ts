import { z } from "../zod";
import { Servidor } from "./mcp";
import { ler as lerProjetos, salvar as salvarProjetos, type Projetos } from "./projetos";
import type { Registro } from "./plugins";

/** Armazenamento no navegador do dono (nada disto vai ao servidor, exceto o que o dono manda numa chamada). */
const MCP = "maximus.mcp.v1";
const PLUGINS = "maximus.plugins.v1";
export const EVENTO = "maximus:extensoes";

const Servidores = z.array(Servidor).max(5);
const Plugins = z.array(z.object({ nome: z.string().max(40), versao: z.string().max(20), ativo: z.boolean() }).strict()).max(50);

function ler<T>(chave: string, esquema: z.ZodType<T>, vazio: T): T {
  if (typeof localStorage === "undefined") return vazio;
  try {
    const p = esquema.safeParse(JSON.parse(localStorage.getItem(chave) ?? "null"));
    return p.success ? p.data : vazio;
  } catch {
    return vazio;
  }
}
function salvar<T>(chave: string, esquema: z.ZodType<T>, v: T): boolean {
  const p = esquema.safeParse(v);
  if (!p.success) return false;
  try {
    localStorage.setItem(chave, JSON.stringify(p.data));
    window.dispatchEvent(new Event(EVENTO));
    return true;
  } catch {
    return false;
  }
}

export const lerServidores = () => ler(MCP, Servidores, [] as Servidor[]);
export const salvarServidores = (s: Servidor[]) => salvar(MCP, Servidores, s);
export const lerPlugins = () => ler(PLUGINS, Plugins, [] as Registro);
export const salvarPlugins = (r: Registro) => salvar(PLUGINS, Plugins, r);
export const lerProjetosArmazenados = (): Projetos => lerProjetos();
export function salvarProjetosArmazenados(p: Projetos): boolean {
  const ok = salvarProjetos(p);
  if (ok) window.dispatchEvent(new Event(EVENTO));
  return ok;
}
