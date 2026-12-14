"use client";

import { useEffect, useRef, useState } from "react";
import { cabecalhosIA } from "@/lib/conselho";
import { Estado } from "@/lib/pesquisa/profunda";
import { gravar as gravarMem, ler as lerMem } from "@/lib/memoriaMax";
import { recuperar, salvarInteligente } from "@/lib/memoriaInteligente";
import { memoriaParaChat } from "@/lib/neural/sessao";
import Markdown from "./Markdown";

const CHAVE = "maximus.pesquisa.estado.v1";

/** Salva na memória do Max os achados citados da pesquisa (origem "pesquisa profunda"); contradições entram como hipótese. */
export function salvarNaMemoria(estado: Estado): number {
  let itens = lerMem();
  let n = 0;
  for (const a of estado.achados.slice(0, 6)) {
    const refs = a.fontes.map((i) => estado.fontes.find((f) => f.n === i)?.url).filter((u) => u && !u.startsWith("local:"));
    try { itens = salvarInteligente(itens, { categoria: "semantica", titulo: a.texto.slice(0, 60), texto: `${a.texto} (fontes: ${refs.join(" ").slice(0, 300) || "documentos locais"})`.slice(0, 780), natureza: "fato", origem: "pesquisa profunda" }).itens; n++; } catch { break; }
  }
  for (const c of estado.contradicoes.slice(0, 2)) {
    try { itens = salvarInteligente(itens, { categoria: "semantica", titulo: `Divergência: ${c.tema}`.slice(0, 60), texto: `Fontes divergem. A: ${c.a.texto} | B: ${c.b.texto}`.slice(0, 780), natureza: "hipotese", origem: "pesquisa profunda" }).itens; n++; } catch { break; }
  }
  gravarMem(itens);
  return n;
}

export default function PesquisaProfunda() {
  const [pergunta, setPergunta] = useState("");
  const [etapas, setEtapas] = useState<string[]>([]);
  const [relatorio, setRelatorio] = useState("");
  const [erro, setErro] = useState("");
  const [rodando, setRodando] = useState(false);
  const [salvos, setSalvos] = useState<number | null>(null);
  const [pendente, setPendente] = useState<Estado | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => { try { const p = Estado.safeParse(JSON.parse(localStorage.getItem(CHAVE) ?? "null")); if (p.success && p.data.fase !== "pronto") setPendente(p.data); } catch { /* sem estado */ } }, []);

  async function rodar(retomar?: Estado) {
    const q = (retomar?.pergunta ?? pergunta).trim();
    if (rodando || q.length < 5) return;
    setRodando(true); setErro(""); setRelatorio(""); setSalvos(null); setEtapas(retomar ? [`Retomando da fase “${retomar.fase}”, rodada ${retomar.rodada}.`] : []);
    ctrl.current = new AbortController();
    // documentos e memória do dono entram na mesma investigação
    const locais = [...memoriaParaChat(q).map((t) => ({ titulo: t.titulo, texto: t.trecho })), ...recuperar(lerMem(), q, { max: 3 }).map((r) => ({ titulo: `memória: ${r.item.titulo}`, texto: r.item.texto }))].slice(0, 6);
    try {
      const res = await fetch("/api/pesquisa", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ pergunta: q, locais, ...(retomar ? { retomar } : {}) }), credentials: "same-origin", signal: ctrl.current.signal });
      if (!res.ok || !res.body) { const j = (await res.json().catch(() => ({}))) as { error?: unknown }; throw new Error(typeof j.error === "string" ? j.error : "Não consegui iniciar a pesquisa."); }
      const leitor = res.body.getReader(); const dec = new TextDecoder(); let resto = ""; let terminou = false;
      const trata = (l: string) => {
        if (!l.trim()) return;
        let ev: { t?: string; fase?: string; rodada?: number; detalhe?: string; estado?: unknown; relatorio?: string; erro?: string };
        try { ev = JSON.parse(l); } catch { return; }
        if (ev.t === "etapa") setEtapas((x) => [...x, `${ev.fase} (rodada ${ev.rodada}): ${ev.detalhe}`]);
        else if (ev.t === "estado") { const p = Estado.safeParse(ev.estado); if (p.success) { try { localStorage.setItem(CHAVE, JSON.stringify(p.data)); } catch { /* cheio */ } } }
        else if (ev.t === "fim" && typeof ev.relatorio === "string") { terminou = true; setRelatorio(ev.relatorio); const p = Estado.safeParse(ev.estado); if (p.success) { setSalvos(salvarNaMemoria(p.data)); try { localStorage.removeItem(CHAVE); } catch { /* ok */ } setPendente(null); } }
        else if (ev.t === "erro") { terminou = true; setErro(ev.erro ?? "Erro na pesquisa."); try { const p = Estado.safeParse(JSON.parse(localStorage.getItem(CHAVE) ?? "null")); if (p.success && p.data.fase !== "pronto") setPendente(p.data); } catch { /* sem estado */ } }
      };
      for (;;) { const { done, value } = await leitor.read(); if (done) break; resto += dec.decode(value, { stream: true }); let i: number; while ((i = resto.indexOf("\n")) >= 0) { trata(resto.slice(0, i)); resto = resto.slice(i + 1); } }
      trata(resto);
      if (!terminou) { setErro("A conexão caiu antes do fim. O último estado foi salvo: use “Retomar”."); try { const p = Estado.safeParse(JSON.parse(localStorage.getItem(CHAVE) ?? "null")); if (p.success) setPendente(p.data); } catch { /* sem estado */ } }
    } catch (e) { if ((e as Error).name !== "AbortError") setErro((e as Error).message || "Falha na pesquisa."); }
    finally { setRodando(false); }
  }

  return (
    <section aria-label="Pesquisa profunda">
      <h3 className="h3">Pesquisa profunda</h3>
      <p className="note">Divide a pergunta, busca ao mesmo tempo na Wikipédia (pt e en), OpenAlex, Crossref, arXiv e nos seus documentos e memória, lê as páginas, cruza as fontes, aponta contradições, pesquisa de novo onde há lacuna e entrega um relatório com fontes verificadas pelo sistema. Precisa de IA conectada. Os achados vão para a memória do Max.</p>
      <label className="field grow"><span>Pergunta</span><input value={pergunta} onChange={(e) => setPergunta(e.target.value)} maxLength={500} placeholder="ex.: Jejum intermitente melhora a saúde metabólica além da perda de peso?" /></label>
      <button type="button" className="ask" onClick={() => void rodar()} disabled={rodando || pergunta.trim().length < 5}>{rodando ? "Pesquisando…" : "Pesquisar a fundo"}</button>{" "}
      {rodando && <button type="button" className="ghost" onClick={() => ctrl.current?.abort()}>Cancelar</button>}
      {pendente && !rodando && <button type="button" className="ghost" onClick={() => void rodar(pendente)}>Retomar pesquisa interrompida: “{pendente.pergunta.slice(0, 50)}”</button>}
      {etapas.length > 0 && <ol aria-label="Etapas da pesquisa">{etapas.map((e, i) => <li key={i}>{e}</li>)}</ol>}
      {erro && <p role="alert" className="note">{erro}</p>}
      {relatorio && <div role="region" aria-label="Relatório da pesquisa"><Markdown text={relatorio} /></div>}
      {salvos !== null && <p className="note" role="status">{salvos} achado(s) salvo(s) na memória do Max.</p>}
    </section>
  );
}
