/**
 * Autodiagnóstico: só reporta o que foi medido agora neste aparelho e neste servidor.
 * `coletar` lê sinais reais; `avaliar` é pura (testável) e transforma sinais em itens com situação e sugestão.
 */
export type Sinais = {
  online: boolean | null;
  armazenamentoLocal: boolean;
  /** bytes usados e cota, se o navegador informar */
  usado: number | null;
  cota: number | null;
  webgl: boolean;
  serviceWorker: boolean;
  memoriaGB: number | null;
  nucleos: number | null;
  /** respostas do servidor; null = não respondeu */
  servidor: { orcamento: { provedor: string; usadoHoje: number; limiteDia: number; recusadas: number }[] | null; registro: { chamaveis: number; total: number } | null };
};
export type Situacao = "ok" | "atencao" | "falha" | "desconhecido";
export type Item = { id: string; nome: string; situacao: Situacao; detalhe: string; sugestao?: string };

export function avaliar(s: Sinais): Item[] {
  const it: Item[] = [];
  const add = (id: string, nome: string, situacao: Situacao, detalhe: string, sugestao?: string) => it.push({ id, nome, situacao, detalhe, ...(sugestao ? { sugestao } : {}) });
  add("rede", "Conexão", s.online === null ? "desconhecido" : s.online ? "ok" : "atencao", s.online === null ? "o navegador não informou" : s.online ? "online" : "sem rede: só funciona o que é local", s.online === false ? "Reconecte para usar os modelos de IA." : undefined);
  add("armazenamento", "Armazenamento deste aparelho", s.armazenamentoLocal ? "ok" : "falha", s.armazenamentoLocal ? "gravação local disponível" : "o navegador bloqueia gravação local (modo privado?)", s.armazenamentoLocal ? undefined : "Saia do modo privado, senão memória, decisões e reflexões não são guardadas.");
  if (s.usado !== null && s.cota) {
    const pct = s.usado / s.cota;
    add("cota", "Espaço usado", pct > 0.8 ? "atencao" : "ok", `${(s.usado / 1e6).toFixed(1)} MB de ${(s.cota / 1e6).toFixed(0)} MB (${Math.round(pct * 100)}%)`, pct > 0.8 ? "Faça um backup em Continuidade e apague o que não usa." : undefined);
  }
  add("webgl", "Gráficos 3D (WebGL)", s.webgl ? "ok" : "atencao", s.webgl ? "disponível" : "indisponível: o 3D cai para o painel 2D");
  add("offline", "Modo offline (service worker)", s.serviceWorker ? "ok" : "atencao", s.serviceWorker ? "registrado" : "não registrado: sem cache para uso sem rede");
  if (s.memoriaGB !== null || s.nucleos !== null) add("hardware", "Aparelho", "ok", `${s.nucleos ?? "?"} núcleos, ${s.memoriaGB !== null ? `${s.memoriaGB} GB de memória (valor aproximado do navegador)` : "memória não informada"}`);
  if (s.servidor.orcamento === null) add("orcamento", "Orçamento do servidor", "desconhecido", "o servidor não respondeu (sem acesso ou fora do ar)");
  else {
    const cheios = s.servidor.orcamento.filter((p) => p.limiteDia > 0 && p.usadoHoje / p.limiteDia >= 0.9);
    const recusas = s.servidor.orcamento.reduce((n, p) => n + p.recusadas, 0);
    add("orcamento", "Orçamento do servidor", cheios.length ? "atencao" : "ok", cheios.length ? `perto do teto hoje: ${cheios.map((p) => p.provedor).join(", ")}` : `dentro do limite${recusas ? `, ${recusas} chamada(s) recusada(s) desde o início da instância` : ""}`, cheios.length ? "Use o regime Rápido ou espere o dia virar." : undefined);
  }
  if (s.servidor.registro === null) add("modelos", "Modelos chamáveis", "desconhecido", "o servidor não respondeu");
  else add("modelos", "Modelos chamáveis", s.servidor.registro.chamaveis === 0 ? "falha" : s.servidor.registro.chamaveis < 3 ? "atencao" : "ok", `${s.servidor.registro.chamaveis} de ${s.servidor.registro.total} do registro têm chave no servidor`, s.servidor.registro.chamaveis === 0 ? "Sem chave no servidor o Max usa só o cérebro local; configure em Conexões ou nas variáveis da Vercel." : undefined);
  return it;
}

export const resumo = (itens: Item[]) => ({ ok: itens.filter((i) => i.situacao === "ok").length, atencao: itens.filter((i) => i.situacao === "atencao").length, falha: itens.filter((i) => i.situacao === "falha").length, desconhecido: itens.filter((i) => i.situacao === "desconhecido").length });

async function json<T>(f: typeof fetch, url: string): Promise<T | null> {
  try {
    const r = await f(url, { credentials: "same-origin" });
    return r.ok ? ((await r.json()) as T) : null;
  } catch {
    return null;
  }
}

export async function coletar(f: typeof fetch = fetch): Promise<Sinais> {
  const nav = typeof navigator === "undefined" ? undefined : (navigator as Navigator & { deviceMemory?: number });
  let armazenamentoLocal = false;
  try { localStorage.setItem("maximus.diag", "1"); localStorage.removeItem("maximus.diag"); armazenamentoLocal = true; } catch { /* bloqueado */ }
  let usado: number | null = null, cota: number | null = null;
  try { const e = await nav?.storage?.estimate?.(); usado = e?.usage ?? null; cota = e?.quota ?? null; } catch { /* sem estimativa */ }
  let webgl = false;
  try { const c = document.createElement("canvas"); webgl = !!(c.getContext("webgl2") || c.getContext("webgl")); } catch { /* sem canvas */ }
  const [orc, reg] = await Promise.all([
    json<{ provedores: { provedor: string; usadoHoje: number; limiteDia: number; recusadas: number }[] }>(f, "/api/orcamento"),
    json<{ modelos: { disponibilidade?: { chamavel: boolean } }[] }>(f, "/api/registro"),
  ]);
  return {
    online: nav ? nav.onLine : null, armazenamentoLocal, usado, cota, webgl,
    serviceWorker: !!nav?.serviceWorker?.controller,
    memoriaGB: nav?.deviceMemory ?? null, nucleos: nav?.hardwareConcurrency ?? null,
    servidor: { orcamento: orc?.provedores ?? null, registro: reg ? { total: reg.modelos.length, chamaveis: reg.modelos.filter((m) => m.disponibilidade?.chamavel).length } : null },
  };
}
