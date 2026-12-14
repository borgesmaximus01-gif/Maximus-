"use client";

import { useEffect, useRef, useState } from "react";
import { cabecalhosIA } from "@/lib/conselho";
import { ExecCliente, type Item } from "@/lib/exec/cliente";
import { codeAct, type Msg, type Passo } from "@/lib/exec/codeact";
import type { Sandbox } from "@/lib/exec/sandbox";

/** Ambiente de execução isolado: Python (REPL persistente), terminal, arquivos e o modo "Max programa e testa" (CodeAct). */
export default function ExecutorPainel() {
  const cli = useRef<ExecCliente | null>(null);
  const [aba, setAba] = useState<"python" | "terminal" | "arquivos" | "max">("python");
  const [codigo, setCodigo] = useState("x = 6 * 7\nprint('resposta:', x)");
  const [saida, setSaida] = useState("");
  const [linha, setLinha] = useState("");
  const [term, setTerm] = useState("Terminal do ambiente isolado. Digite help.\n");
  const [cwd, setCwd] = useState("~");
  const [itens, setItens] = useState<Item[]>([]);
  const [aberto, setAberto] = useState<{ nome: string; texto: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [tarefa, setTarefa] = useState("");
  const [passos, setPassos] = useState<Passo[]>([]);
  const [resposta, setResposta] = useState("");
  const [erro, setErro] = useState("");
  const [vars, setVars] = useState<string[]>([]);
  const ctrl = useRef<AbortController | null>(null);

  const c = () => (cli.current ??= new ExecCliente());
  useEffect(() => () => cli.current?.encerrar(), []);

  async function rodar() {
    setOcupado(true); setErro("");
    try {
      const r = await c().executar(codigo);
      setSaida((r.saida || "") + (r.erro ? `\n${r.erro}` : r.valor ? `\n=> ${r.valor}` : "") + (r.cortada ? "\n[saída cortada]" : "") + `\n— ${r.ms} ms`);
      setVars(await c().variaveis());
    } catch (e) { setErro(e instanceof Error ? e.message : "Falhou."); } finally { setOcupado(false); }
  }
  async function comando(e: React.FormEvent) {
    e.preventDefault();
    if (!linha.trim() || ocupado) return;
    const l = linha; setLinha(""); setOcupado(true); setErro("");
    try {
      const r = await c().terminal(l);
      setCwd(r.cwd.replace("/home/pyodide/work", "~"));
      setTerm((t) => `${t}${cwd}$ ${l}\n${r.saida}`);
    } catch (e2) { setErro(e2 instanceof Error ? e2.message : "Falhou."); } finally { setOcupado(false); }
  }
  async function atualizarArquivos() {
    setErro("");
    try { setItens(await c().listar(".")); } catch (e) { setErro(e instanceof Error ? e.message : "Falhou."); }
  }
  async function abrir(nome: string) {
    try { setAberto({ nome, texto: await c().ler(nome) }); } catch (e) { setErro(e instanceof Error ? e.message : "Falhou."); }
  }
  async function salvar() {
    if (!aberto) return;
    try { await c().gravar(aberto.nome, aberto.texto); await atualizarArquivos(); } catch (e) { setErro(e instanceof Error ? e.message : "Falhou."); }
  }
  async function programar() {
    if (tarefa.trim().length < 5) return;
    setOcupado(true); setErro(""); setPassos([]); setResposta("");
    ctrl.current = new AbortController();
    // o CodeAct usa o mesmo ambiente do worker, por uma ponte que expõe só executar()
    const ponte = { executar: (cod: string) => c().executar(cod) } as unknown as Sandbox;
    try {
      const r = await codeAct({
        tarefa, sandbox: ponte, sinal: ctrl.current.signal, emit: (p) => setPassos((x) => [...x, p]),
        llm: async (mensagens: Msg[]) => {
          const res = await fetch("/api/turno", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ mensagens }), credentials: "same-origin", signal: ctrl.current?.signal });
          const d = (await res.json().catch(() => ({}))) as { texto?: string; erro?: string };
          if (!res.ok || !d.texto) throw new Error(d.erro ?? `Falhou (${res.status}).`);
          return d.texto;
        },
      });
      setResposta(r.resposta);
    } catch (e) { setErro(e instanceof Error ? e.message : "Falhou."); } finally { setOcupado(false); }
  }

  const abas: [typeof aba, string][] = [["python", "Python"], ["terminal", "Terminal"], ["arquivos", "Arquivos"], ["max", "Max programa"]];
  return (
    <section aria-label="Ambiente de execução isolado" style={{ marginTop: 16 }}>
      <h3>Ambiente de execução</h3>
      <p className="lead">Python de verdade rodando no seu navegador (WebAssembly), isolado: sem internet, sem acesso ao seu computador. As variáveis e os arquivos duram enquanto esta página estiver aberta.</p>
      <div role="tablist" aria-label="Ferramentas de execução" className="ideas-row">
        {abas.map(([k, n]) => <button key={k} role="tab" type="button" aria-selected={aba === k} onClick={() => { setAba(k); if (k === "arquivos") void atualizarArquivos(); }}>{n}</button>)}
      </div>
      {erro && <p role="alert" className="aviso">{erro}</p>}
      {aba === "python" && (
        <div>
          <label className="field">Código Python<textarea value={codigo} onChange={(e) => setCodigo(e.target.value)} rows={6} maxLength={40000} aria-label="Código Python" spellCheck={false} style={{ fontFamily: "monospace" }} /></label>
          <button type="button" className="primary" disabled={ocupado} onClick={rodar}>{ocupado ? "Executando…" : "Executar"}</button>{" "}
          <button type="button" disabled={ocupado} onClick={async () => { try { await c().reiniciar(); setVars([]); setSaida("Variáveis limpas."); } catch (e) { setErro(e instanceof Error ? e.message : "Falhou."); } }}>Limpar variáveis</button>
          {vars.length > 0 && <p className="hint">Variáveis vivas: {vars.join(", ")}</p>}
          <pre aria-label="Saída do Python" aria-live="polite" style={{ whiteSpace: "pre-wrap" }}>{saida}</pre>
        </div>
      )}
      {aba === "terminal" && (
        <div>
          <pre aria-label="Terminal" style={{ whiteSpace: "pre-wrap", maxHeight: 280, overflow: "auto" }}>{term}</pre>
          <form onSubmit={comando}><label className="field">{cwd} $<input value={linha} onChange={(e) => setLinha(e.target.value)} aria-label="Comando do terminal" autoComplete="off" spellCheck={false} maxLength={2000} /></label><button type="submit" disabled={ocupado}>Executar comando</button></form>
        </div>
      )}
      {aba === "arquivos" && (
        <div>
          <button type="button" onClick={atualizarArquivos}>Atualizar</button>
          <ul aria-label="Arquivos do ambiente">{itens.length === 0 ? <li>Nenhum arquivo ainda.</li> : itens.map((i) => <li key={i.nome}>{i.pasta ? `${i.nome}/` : <button type="button" onClick={() => abrir(i.nome)}>{i.nome}</button>} {!i.pasta && <small>{i.bytes} bytes</small>}</li>)}</ul>
          {aberto && <div><label className="field">{aberto.nome}<textarea value={aberto.texto} onChange={(e) => setAberto({ ...aberto, texto: e.target.value })} rows={8} aria-label={`Conteúdo de ${aberto.nome}`} style={{ fontFamily: "monospace" }} /></label><button type="button" onClick={salvar}>Salvar arquivo</button></div>}
        </div>
      )}
      {aba === "max" && (
        <div>
          <label className="field">Tarefa de programação<textarea value={tarefa} onChange={(e) => setTarefa(e.target.value)} rows={3} maxLength={3000} aria-label="Tarefa para o Max programar" placeholder="Ex.: calcule os 20 primeiros números primos e mostre a soma" /></label>
          <button type="button" className="primary" disabled={ocupado} onClick={programar}>{ocupado ? "Programando…" : "Programar e executar"}</button>{" "}
          {ocupado && <button type="button" onClick={() => ctrl.current?.abort()}>Cancelar</button>}
          <ol aria-label="Passos executados">{passos.map((p) => <li key={p.n}><pre style={{ whiteSpace: "pre-wrap" }}>{p.codigo}</pre><pre style={{ whiteSpace: "pre-wrap" }}>{p.resultado.ok ? p.resultado.saida || "(sem saída)" : `ERRO: ${p.resultado.erro}`}</pre></li>)}</ol>
          {resposta && <p><strong>Resultado:</strong> {resposta}</p>}
        </div>
      )}
    </section>
  );
}
