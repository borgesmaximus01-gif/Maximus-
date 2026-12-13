"use client";

import { useEffect, useState } from "react";
import { apagarDecisao, gravarDecisoes, lerDecisoes, paraRevisar, registrar, registrarResultado, type Decisao } from "@/lib/nucleo/decisoes";
import { adicionar, apagarReflexao, buscarReflexoes, gravarReflexoes, humorMedio, lerReflexoes, semanalFeita, sequenciaSemanal, type Reflexao } from "@/lib/nucleo/reflexoes";
import { contestar, type ResultadoContestacao } from "@/lib/nucleo/contestador";
import { avaliar, coletar, resumo, type Item } from "@/lib/nucleo/diagnostico";
import { exportar, guardarRetomada, importar, lerRetomada, type Retomada } from "@/lib/nucleo/continuidade";
import { isoDia } from "@/lib/nucleo/armazem";
import { META, linhas, resumir, type NoAparelho, type NoServidor } from "@/lib/nucleo/capacidade";

type Sub = "decisoes" | "reflexoes" | "contestador" | "diagnostico" | "capacidade" | "continuidade";
const SUBS: [Sub, string][] = [["decisoes", "Decisões"], ["reflexoes", "Reflexões"], ["contestador", "Contestador"], ["diagnostico", "Autodiagnóstico"], ["capacidade", "Capacidade"], ["continuidade", "Continuidade"]];
const hoje = () => isoDia(new Date());
const mais = (dias: number) => { const d = new Date(); d.setDate(d.getDate() + dias); return isoDia(d); };

export default function Nucleo() {
  const [sub, setSub] = useState<Sub>("decisoes");
  return (
    <div className="panel">
      <div className="seg-btns" role="group" aria-label="Seção do Núcleo">
        {SUBS.map(([id, nome]) => (<button key={id} type="button" className={sub === id ? "on" : ""} aria-pressed={sub === id} onClick={() => setSub(id)}>{nome}</button>))}
      </div>
      {sub === "decisoes" && <Decisoes />}
      {sub === "reflexoes" && <Reflexoes />}
      {sub === "contestador" && <Contestador />}
      {sub === "diagnostico" && <Diagnostico />}
      {sub === "capacidade" && <Capacidade />}
      {sub === "continuidade" && <Continuidade />}
    </div>
  );
}

function Decisoes() {
  const [l, setL] = useState<Decisao[]>([]);
  const [f, setF] = useState({ titulo: "", contexto: "", escolha: "", alternativas: "", expectativa: "", dias: "30" });
  const [msg, setMsg] = useState("");
  const [fechando, setFechando] = useState<string | null>(null);
  const [res, setRes] = useState({ resultado: "", aprendizado: "" });
  useEffect(() => setL(lerDecisoes()), []);
  const aplicar = (n: Decisao[]) => { setL(n); if (!gravarDecisoes(n)) setMsg("Não consegui guardar neste navegador."); };
  const devidas = paraRevisar(l, hoje());
  return (
    <section className="sub" aria-label="Memória de Decisões">
      <h3 className="h3">Memória de Decisões</h3>
      <p className="note">Registre o que decidiu, por quê e o que espera. Na data marcada, o Max cobra a revisão do que realmente aconteceu. Fica só neste aparelho.</p>
      {devidas.length > 0 && <p role="status"><b>{devidas.length} decisão(ões) para revisar hoje:</b> {devidas.map((d) => d.titulo).join("; ")}</p>}
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); try { aplicar(registrar(l, { titulo: f.titulo.trim(), contexto: f.contexto.trim(), escolha: f.escolha.trim(), alternativas: f.alternativas.split(";").map((x) => x.trim()).filter(Boolean).slice(0, 6), expectativa: f.expectativa.trim(), revisarEm: mais(Math.max(1, Number(f.dias) || 30)) }, hoje())); setF({ ...f, titulo: "", contexto: "", escolha: "", alternativas: "", expectativa: "" }); setMsg("Decisão registrada."); } catch (er) { setMsg(er instanceof Error ? er.message : "Confira os campos."); } }}>
        <label className="field grow"><span>Decisão</span><input value={f.titulo} onChange={(e) => setF({ ...f, titulo: e.target.value })} maxLength={100} required /></label>
        <label className="field grow"><span>Contexto</span><input value={f.contexto} onChange={(e) => setF({ ...f, contexto: e.target.value })} maxLength={600} /></label>
        <label className="field grow"><span>O que escolhi</span><input value={f.escolha} onChange={(e) => setF({ ...f, escolha: e.target.value })} maxLength={300} required /></label>
        <label className="field grow"><span>Alternativas (separe com ;)</span><input value={f.alternativas} onChange={(e) => setF({ ...f, alternativas: e.target.value })} /></label>
        <label className="field grow"><span>O que espero que aconteça</span><input value={f.expectativa} onChange={(e) => setF({ ...f, expectativa: e.target.value })} maxLength={400} /></label>
        <label className="field estreito"><span>Revisar em (dias)</span><input value={f.dias} onChange={(e) => setF({ ...f, dias: e.target.value.replace(/\D/g, "").slice(0, 3) })} inputMode="numeric" /></label>
        <button type="submit" className="ask">Registrar</button>
      </form>
      {msg && <p className="note" role="status">{msg}</p>}
      {l.length === 0 ? <p className="note">Nenhuma decisão registrada ainda.</p> : (
        <ul>{l.map((d) => (
          <li key={d.id}>
            <b>{d.titulo}</b> <small>· {d.criada} · revisar em {d.revisarEm}{d.revisada ? ` · revisada em ${d.revisada}` : ""}</small>
            <br />Escolhi: {d.escolha}{d.expectativa ? ` · Esperava: ${d.expectativa}` : ""}
            {d.resultado && <><br />Aconteceu: {d.resultado}{d.aprendizado ? ` · Aprendi: ${d.aprendizado}` : ""}</>}
            {!d.revisada && fechando !== d.id && <> <button type="button" className="ghost" onClick={() => { setFechando(d.id); setRes({ resultado: "", aprendizado: "" }); }}>Registrar resultado</button></>}
            {" "}<button type="button" className="ghost" onClick={() => aplicar(apagarDecisao(l, d.id))}>Apagar</button>
            {fechando === d.id && (
              <form className="linha-form" onSubmit={(e) => { e.preventDefault(); try { aplicar(registrarResultado(l, d.id, res.resultado.trim(), res.aprendizado.trim(), hoje())); setFechando(null); } catch { setMsg("Confira o resultado."); } }}>
                <label className="field grow"><span>O que aconteceu</span><input value={res.resultado} onChange={(e) => setRes({ ...res, resultado: e.target.value })} maxLength={600} required /></label>
                <label className="field grow"><span>O que aprendi</span><input value={res.aprendizado} onChange={(e) => setRes({ ...res, aprendizado: e.target.value })} maxLength={600} /></label>
                <button type="submit" className="ask">Salvar</button>
              </form>
            )}
          </li>))}
        </ul>
      )}
    </section>
  );
}

function Reflexoes() {
  const [l, setL] = useState<Reflexao[]>([]);
  const [texto, setTexto] = useState("");
  const [tipo, setTipo] = useState<Reflexao["tipo"]>("diaria");
  const [humor, setHumor] = useState("");
  const [tags, setTags] = useState("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  useEffect(() => setL(lerReflexoes()), []);
  const aplicar = (n: Reflexao[]) => { setL(n); if (!gravarReflexoes(n)) setMsg("Não consegui guardar neste navegador."); };
  const h = hoje();
  const hm = humorMedio(l, h);
  return (
    <section className="sub" aria-label="Reflexões">
      <h3 className="h3">Reflexões</h3>
      <p className="note">Diário privado, só neste aparelho. A reflexão semanal é uma meta: {semanalFeita(l, h) ? "esta semana já foi feita." : "esta semana ainda não foi feita."} Sequência: {sequenciaSemanal(l, h)} semana(s). Humor médio (14 dias): {hm ?? "sem registros"}.</p>
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); try { aplicar(adicionar(l, { data: h, tipo, texto: texto.trim(), ...(humor ? { humor: Number(humor) } : {}), tags: tags.split(",").map((x) => x.trim()).filter(Boolean).slice(0, 6) })); setTexto(""); setTags(""); setHumor(""); setMsg("Reflexão guardada."); } catch (er) { setMsg(er instanceof Error ? er.message : "Escreva a reflexão."); } }}>
        <label className="field"><span>Tipo</span><select value={tipo} onChange={(e) => setTipo(e.target.value as Reflexao["tipo"])}><option value="diaria">Diária</option><option value="semanal">Semanal</option><option value="livre">Livre</option></select></label>
        <label className="field estreito"><span>Humor (1 a 5)</span><select value={humor} onChange={(e) => setHumor(e.target.value)}><option value="">—</option>{[1, 2, 3, 4, 5].map((n) => (<option key={n} value={n}>{n}</option>))}</select></label>
        <label className="field grow"><span>Reflexão</span><textarea value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={4000} rows={4} required /></label>
        <label className="field grow"><span>Marcadores (separe com vírgula)</span><input value={tags} onChange={(e) => setTags(e.target.value)} /></label>
        <button type="submit" className="ask">Guardar</button>
      </form>
      {msg && <p className="note" role="status">{msg}</p>}
      <label className="field"><span>Buscar nas reflexões</span><input value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} /></label>
      <ul>{buscarReflexoes(l, q).slice(0, 30).map((r) => (
        <li key={r.id}><small>{r.data} · {r.tipo}{r.humor ? ` · humor ${r.humor}` : ""}{r.tags.length ? ` · ${r.tags.join(", ")}` : ""}</small><br />{r.texto} <button type="button" className="ghost" onClick={() => aplicar(apagarReflexao(l, r.id))}>Apagar</button></li>
      ))}</ul>
      {l.length === 0 && <p className="note">Nenhuma reflexão ainda.</p>}
    </section>
  );
}

function Contestador() {
  const [a, setA] = useState("");
  const [c, setC] = useState("");
  const [busy, setBusy] = useState(false);
  const [r, setR] = useState<ResultadoContestacao | null>(null);
  return (
    <section className="sub" aria-label="Contestador">
      <h3 className="h3">Contestador</h3>
      <p className="note">Escreva um plano ou uma crença. O Max procura os furos em vez de concordar. Usa os modelos de IA de verdade; sem eles, avisa em vez de fingir.</p>
      <form className="linha-form" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setR(null); setR(await contestar(a, c)); setBusy(false); }}>
        <label className="field grow"><span>Afirmação ou plano</span><textarea value={a} onChange={(e) => setA(e.target.value)} maxLength={900} rows={4} required /></label>
        <label className="field grow"><span>Contexto (opcional)</span><input value={c} onChange={(e) => setC(e.target.value)} maxLength={600} /></label>
        <button type="submit" className="ask" disabled={busy}>{busy ? "Contestando…" : "Contestar"}</button>
      </form>
      {r && (r.ok ? (<><pre style={{ whiteSpace: "pre-wrap" }}>{r.texto}</pre>{r.modelos.length > 0 && <small className="note">Respondido por: {r.modelos.join(" · ")}</small>}</>) : <p className="note" role="status">{r.motivo}</p>)}
    </section>
  );
}

const ROT: Record<Item["situacao"], string> = { ok: "ok", atencao: "atenção", falha: "falha", desconhecido: "sem dado" };
function Diagnostico() {
  const [itens, setItens] = useState<Item[] | null>(null);
  const [busy, setBusy] = useState(false);
  const rodar = async () => { setBusy(true); setItens(avaliar(await coletar())); setBusy(false); };
  useEffect(() => { void rodar(); }, []);
  const r = itens ? resumo(itens) : null;
  return (
    <section className="sub" aria-label="Autodiagnóstico">
      <h3 className="h3">Autodiagnóstico</h3>
      <p className="note">Só mostra o que foi medido agora, neste aparelho e no servidor.</p>
      <button type="button" className="ask" onClick={() => void rodar()} disabled={busy}>{busy ? "Medindo…" : "Medir de novo"}</button>
      {r && <p role="status">{r.ok} ok · {r.atencao} atenção · {r.falha} falha · {r.desconhecido} sem dado</p>}
      <ul>{(itens ?? []).map((i) => (<li key={i.id}><b>{i.nome}</b> — {ROT[i.situacao]}: {i.detalhe}{i.sugestao ? <><br /><small>Sugestão: {i.sugestao}</small></> : null}</li>))}</ul>
    </section>
  );
}

function Capacidade() {
  const [serv, setServ] = useState<NoServidor | null>(null);
  const [ap, setAp] = useState<NoAparelho | null>(null);
  const [feito, setFeito] = useState(false);
  const [busy, setBusy] = useState(false);
  const medir = async () => {
    setBusy(true);
    const t0 = performance.now();
    let s: NoServidor | null = null;
    let lat: number | null = null;
    try {
      const r = await fetch("/api/capacidade", { cache: "no-store" });
      if (r.ok) { s = ((await r.json()) as { servidor: NoServidor }).servidor; lat = Math.round(performance.now() - t0); }
    } catch { /* sem resposta */ }
    const nav = navigator as Navigator & { deviceMemory?: number };
    let usado: number | null = null; let cota: number | null = null;
    try { const e = await navigator.storage?.estimate?.(); if (e?.quota) { cota = Math.round(e.quota / 1e6); usado = Math.round((e.usage ?? 0) / 1e6); } } catch { /* sem estimate */ }
    let gpu: string | null = null;
    try {
      const gl = document.createElement("canvas").getContext("webgl");
      const ext = gl?.getExtension("WEBGL_debug_renderer_info");
      gpu = gl ? String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)) : null;
    } catch { /* sem WebGL */ }
    const b0 = performance.now(); let acc = 0; for (let i = 0; i < 5_000_000; i++) acc += i % 7; const bench = acc >= 0 ? Math.round(performance.now() - b0) : null;
    setServ(s);
    setAp({ origem: "aparelho", nucleos: nav.hardwareConcurrency ?? null, ramGiB: nav.deviceMemory ?? null, usadoMB: usado, cotaMB: cota, gpu, benchMs: bench, latenciaApiMs: lat });
    setFeito(true); setBusy(false);
  };
  useEffect(() => { void medir(); }, []);
  const rs = feito ? resumir({ servidor: serv, aparelho: ap }) : null;
  return (
    <section className="sub" aria-label="Capacidade real">
      <h3 className="h3">Capacidade real</h3>
      <p className="note">Metas do projeto: {META.ramGiB} GiB de RAM utilizável e {META.discoGB} GB de armazenamento útil, sem custo. Aqui aparece só o que foi medido agora; nada é contado se não estiver provisionado.</p>
      <button type="button" className="ask" onClick={() => void medir()} disabled={busy}>{busy ? "Medindo…" : "Medir de novo"}</button>
      {rs && (
        <p role="status">
          Meta de RAM: {rs.atingeRam ? "um nó medido alcança" : `não atingida (maior nó medido: ${rs.ramMedidaGiB} GiB; nós distintos não somam)`}. Meta de disco: não atingida (nenhum disco persistente medido; maior volume visto, efêmero: {rs.discoMedidoGB} GB).
        </p>
      )}
      <ul>{feito && linhas(serv, ap).map((l) => (<li key={l.nome}><b>{l.nome}</b> — {l.valor}{l.origem === "nao-medido" ? " (não medido)" : ""}</li>))}</ul>
      {rs && <ul>{rs.avisos.map((a) => (<li key={a}><small>{a}</small></li>))}</ul>}
    </section>
  );
}

function Continuidade() {
  const [msg, setMsg] = useState("");
  const [ret, setRet] = useState<Retomada | null>(null);
  const [nota, setNota] = useState("");
  useEffect(() => setRet(lerRetomada(localStorage)), []);
  const baixar = async () => {
    const { arquivo, chaves } = await exportar(localStorage);
    const url = URL.createObjectURL(new Blob([JSON.stringify(arquivo)], { type: "application/json" }));
    const a = document.createElement("a"); a.href = url; a.download = `maximus-backup-${hoje()}.json`; a.click(); URL.revokeObjectURL(url);
    setMsg(`Backup baixado com ${chaves.length} conjunto(s) de dados. Chaves de IA, conexões e tokens ficam de fora de propósito.`);
  };
  return (
    <section className="sub" aria-label="Continuidade">
      <h3 className="h3">Protocolo de Continuidade</h3>
      <p className="note">Backup e restauração do que o Max guarda neste aparelho (memória, decisões, reflexões, conversas, metas). Nunca inclui chaves nem tokens.</p>
      <button type="button" className="ask" onClick={() => void baixar()}>Baixar backup</button>
      <label className="field"><span>Restaurar de um backup</span>
        <input type="file" accept="application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; if (f.size > 8_000_000) return setMsg("Arquivo grande demais."); const r = await importar(await f.text(), localStorage); setMsg(r.ok ? `Restaurado: ${r.restauradas.length} conjunto(s). Recarregue a página para ver tudo.${r.ignoradas.length ? ` Ignorado: ${r.ignoradas.length}.` : ""}` : r.motivo); e.target.value = ""; }} />
      </label>
      {msg && <p className="note" role="status">{msg}</p>}
      <h4>Ponto de retomada</h4>
      <p className="note">{ret ? `Último ponto: ${ret.aba}, ${new Date(ret.quando).toLocaleString("pt-BR")}${ret.nota ? ` — ${ret.nota}` : ""}` : "Nenhum ponto guardado."}</p>
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); const r: Retomada = { aba: "nucleo", quando: Date.now(), ...(nota.trim() ? { nota: nota.trim().slice(0, 300) } : {}) }; if (guardarRetomada(localStorage, r)) { setRet(r); setNota(""); } }}>
        <label className="field grow"><span>Onde parei / o que fazer a seguir</span><input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={300} /></label>
        <button type="submit" className="ask">Guardar ponto</button>
      </form>
    </section>
  );
}
