"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { State } from "@/lib/store";
import { paraCron, type Frequencia } from "@/lib/proativo/cron";
import { ACOES, alternarRotina, criarRotina, gravarAlertas, gravarRotinas, lerAlertas, lerRotinas, removerRotina, type Acao, type Alerta, type Rotina } from "@/lib/proativo/rotinas";
import { devidasAgora } from "@/lib/proativo/ciclo";
import { contextoDoApp, fontesDoNavegador } from "@/lib/proativo/runner";
import { CONFIG_PADRAO, gravarConfig, gravarUltimo, lerConfig, lerUltimo, montarDigest, type ConfigDigest, type Digest } from "@/lib/digest";
import { aplicarResultado, exportarPacote, lerPacote } from "@/lib/proativo/servidor";
import { lerProjetosArmazenados } from "@/lib/extensoes/armazem";

const NOME_ACAO: Record<Acao, string> = { atrasadas: "Verificar tarefas atrasadas e sugerir providências", digest: "Gerar o briefing do dia", agente: "Pedir ao agente (precisa de IA conectada)", projeto: "Acompanhar o projeto ativo (precisa de IA conectada)" };
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const quando = (t: number | null) => (t ? new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "—");

/** Relógio das rotinas: roda no app aberto, a cada 30 s e ao voltar para a aba. Montado uma vez, no Shell. */
export function useRelogioRotinas(stateRef: { current: State }, aviso: (msg: string) => void) {
  const rodando = useRef(false);
  useEffect(() => {
    const passo = async () => {
      if (rodando.current || document.visibilityState === "hidden") return;
      rodando.current = true;
      try {
        const pj = lerProjetosArmazenados();
        const ativo = pj.itens.find((p) => p.id === pj.ativo);
        const r = await devidasAgora(contextoDoApp(stateRef.current, ativo ? { nome: ativo.nome, notas: ativo.memoria.map((m) => m.texto) } : undefined));
        if (r.executadas.length) { aviso(`Rotina executada: ${r.executadas.join(", ")}.`); window.dispatchEvent(new Event("maximus:rotinas")); }
      } finally { rodando.current = false; }
    };
    void passo();
    const t = setInterval(() => void passo(), 30_000);
    const v = () => void passo();
    document.addEventListener("visibilitychange", v);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", v); };
  }, [stateRef, aviso]);
}

export default function RotinaPainel({ state, onFalar }: { state: State; onFalar?: (texto: string) => void }) {
  const [rotinas, setRotinas] = useState<Rotina[]>([]);
  const [alertas, setAlertas] = useState<Alerta[]>([]);
  const [msg, setMsg] = useState("");
  const [nome, setNome] = useState("");
  const [freq, setFreq] = useState<Frequencia["tipo"]>("diaria");
  const [hora, setHora] = useState("08:00");
  const [dsem, setDsem] = useState(1);
  const [dmes, setDmes] = useState(1);
  const [expr, setExpr] = useState("*/5 * * * *");
  const [acao, setAcao] = useState<Acao>("atrasadas");
  const [pedido, setPedido] = useState("");
  const [cfg, setCfg] = useState<ConfigDigest>(CONFIG_PADRAO);
  const [dig, setDig] = useState<Digest | null>(null);
  const [gerando, setGerando] = useState(false);
  const [colado, setColado] = useState("");
  const recarregar = useCallback(() => { setRotinas(lerRotinas()); setAlertas(lerAlertas()); }, []);
  useEffect(() => { recarregar(); setCfg(lerConfig()); const u = lerUltimo(); if (u) setDig(u); window.addEventListener("maximus:rotinas", recarregar); return () => window.removeEventListener("maximus:rotinas", recarregar); }, [recarregar]);

  const criar = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const f: Frequencia = freq === "diaria" ? { tipo: "diaria", hora } : freq === "semanal" ? { tipo: "semanal", hora, diaSemana: dsem } : freq === "mensal" ? { tipo: "mensal", hora, diaMes: dmes } : { tipo: "cron", expr };
      const l = criarRotina(rotinas, { nome: nome.trim() || NOME_ACAO[acao].split(" (")[0], cron: paraCron(f), acao, ...(pedido.trim() ? { pedido } : {}) });
      gravarRotinas(l); setRotinas(l); setNome(""); setPedido(""); setMsg("Rotina criada. Ela roda sozinha enquanto o Maximus estiver aberto e recupera o que perdeu quando você voltar.");
    } catch (err) { setMsg(err instanceof Error ? err.message : "Não consegui criar a rotina."); }
  };
  const salvar = (l: Rotina[]) => { gravarRotinas(l); setRotinas(l); };
  const executarAgora = async (r: Rotina) => {
    const l = rotinas.map((x) => (x.id === r.id ? { ...x, proxima: Date.now() - 1 } : x));
    salvar(l);
    await devidasAgora(contextoDoApp(state)); recarregar(); setMsg(`“${r.nome}” executada agora.`);
  };
  const gerar = async () => {
    setGerando(true);
    const d = montarDigest({ agora: new Date(), state, config: cfg, fontes: await fontesDoNavegador() });
    gravarUltimo(d); setDig(d); setGerando(false);
  };
  const exportar = async () => {
    const t = exportarPacote(rotinas, alertas, state);
    const aviso = t.length > 48000 ? " Atenção: passa de 48 KB, o limite de um segredo do GitHub; apague tarefas antigas antes." : "";
    try { await navigator.clipboard.writeText(t); setMsg(`Pacote copiado (${Math.ceil(t.length / 1024)} KB). Cole no segredo MAXIMUS_ROTINAS do repositório (Settings → Secrets and variables → Actions).${aviso}`); }
    catch { setMsg(`Não consegui copiar automaticamente.${aviso}`); }
  };
  const importar = () => {
    try { const r = aplicarResultado({ rotinas, alertas }, lerPacote(colado)); gravarRotinas(r.rotinas); gravarAlertas(r.alertas); recarregar(); setColado(""); setMsg("Resultado do servidor importado."); }
    catch (err) { setMsg(err instanceof Error ? `Pacote inválido: ${err.message.slice(0, 120)}` : "Pacote inválido."); }
  };
  const mudarCfg = (p: Partial<ConfigDigest>) => { const n = { ...cfg, ...p }; setCfg(n); gravarConfig(n); };
  const ouvir = () => { if (dig && "speechSynthesis" in window) { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(dig.falado); u.lang = "pt-BR"; window.speechSynthesis.speak(u); } else if (dig) onFalar?.(dig.falado); };

  return (
    <section aria-label="Rotinas e briefing">
      <h3 className="h3">Briefing do dia</h3>
      <p className="note">Junta tarefas, Google Calendar, Gmail (só leitura) e notícias, e aponta conflitos de agenda. Seção sem conta conectada aparece como “não conectada”. E-mail “importante” é estimado por palavras.</p>
      <fieldset className="linha-form">
        <legend>Conteúdo e horário</legend>
        {(["agenda", "tarefas", "gmail", "noticias", "audio"] as const).map((k) => <label key={k} className="marca"><input type="checkbox" checked={cfg[k]} onChange={(e) => mudarCfg({ [k]: e.target.checked })} /> {({ agenda: "Agenda", tarefas: "Tarefas", gmail: "Gmail", noticias: "Notícias", audio: "Áudio" })[k]}</label>)}
        <label className="field estreito"><span>Horário do briefing</span><input type="time" value={cfg.hora} onChange={(e) => mudarCfg({ hora: e.target.value })} /></label>
      </fieldset>
      <button type="button" className="ask" onClick={() => void gerar()} disabled={gerando}>{gerando ? "Montando…" : "Gerar briefing agora"}</button>{" "}
      {dig && cfg.audio && <button type="button" className="ghost" onClick={ouvir}>Ouvir</button>}
      {dig && <div role="region" aria-label="Briefing"><h4 className="h3">{dig.titulo}</h4>{dig.secoes.filter((s) => s.fonte !== "desligada").map((s) => <div key={s.id}><b>{s.titulo}</b><ul>{s.linhas.map((l, i) => <li key={i}>{l}</li>)}</ul></div>)}</div>}

      <h3 className="h3">Rotinas automáticas</h3>
      <p className="note">Tarefas recorrentes (diária, semanal, mensal ou cron). O estado fica salvo e sobrevive a reinicializações. Com o app fechado nada roda no navegador: ao abrir, as execuções perdidas viram uma só.</p>
      <form className="linha-form" onSubmit={criar}>
        <label className="field"><span>Nome</span><input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} /></label>
        <label className="field"><span>Ação</span><select value={acao} onChange={(e) => setAcao(e.target.value as Acao)}>{ACOES.map((a) => <option key={a} value={a}>{NOME_ACAO[a]}</option>)}</select></label>
        {(acao === "agente" || acao === "projeto") && <label className="field grow"><span>Pedido</span><input value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={600} required /></label>}
        <label className="field"><span>Frequência</span><select value={freq} onChange={(e) => setFreq(e.target.value as Frequencia["tipo"])}><option value="diaria">Todo dia</option><option value="semanal">Toda semana</option><option value="mensal">Todo mês</option><option value="cron">Cron</option></select></label>
        {freq !== "cron" && <label className="field estreito"><span>Hora</span><input type="time" value={hora} onChange={(e) => setHora(e.target.value)} /></label>}
        {freq === "semanal" && <label className="field"><span>Dia</span><select value={dsem} onChange={(e) => setDsem(Number(e.target.value))}>{DIAS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select></label>}
        {freq === "mensal" && <label className="field estreito"><span>Dia do mês</span><input type="number" min={1} max={31} value={dmes} onChange={(e) => setDmes(Number(e.target.value))} /></label>}
        {freq === "cron" && <label className="field"><span>Expressão cron</span><input value={expr} onChange={(e) => setExpr(e.target.value)} maxLength={60} /></label>}
        <button type="submit" className="ask">Criar rotina</button>
      </form>
      {msg && <p className="note" role="status">{msg}</p>}
      {rotinas.length === 0 ? <p className="note">Nenhuma rotina ainda.</p> : (
        <ul aria-label="Rotinas">
          {rotinas.map((r) => (
            <li key={r.id}>
              <b>{r.nome}</b> <small>· {NOME_ACAO[r.acao].split(" (")[0]} · cron {r.cron} · {r.ativa ? `próxima: ${quando(r.proxima)}` : "pausada"}</small>
              {r.ultima && <><br /><small>Última: {quando(r.ultima.quando)} — {r.ultima.ok ? "ok" : "falhou"}: {r.ultima.resumo}{r.ultima.perdidas ? ` (${r.ultima.perdidas} execução(ões) perdida(s) enquanto o app estava fechado)` : ""}</small></>}
              <br />
              <button type="button" className="ghost" onClick={() => void executarAgora(r)}>Executar agora</button>{" "}
              <button type="button" className="ghost" onClick={() => salvar(alternarRotina(rotinas, r.id))}>{r.ativa ? "Pausar" : "Retomar"}</button>{" "}
              <button type="button" className="ghost" onClick={() => salvar(removerRotina(rotinas, r.id))}>Apagar</button>
            </li>
          ))}
        </ul>
      )}
      <h4 className="h3">Rodar com o app fechado (servidor gratuito)</h4>
      <p className="note">O GitHub Actions executa suas rotinas a cada 20 min, sem custo, com o mesmo código. Fica desligado até você ativar (passo a passo em docs/CICLO.md). Calendar e Gmail só entram no briefing gerado aqui no app: o servidor não tem seu login do Google.</p>
      <button type="button" className="ghost" onClick={() => void exportar()}>Copiar pacote para o servidor</button>
      <label className="field"><span>Resultado do servidor (saída de <code>npm run rotinas -- ler</code>)</span><textarea value={colado} onChange={(e) => setColado(e.target.value)} rows={3} maxLength={200000} /></label>
      <button type="button" className="ghost" onClick={importar} disabled={!colado.trim()}>Importar do servidor</button>
      <h4 className="h3">Alertas</h4>
      {alertas.length === 0 ? <p className="note">Nenhum alerta.</p> : (
        <ul aria-label="Alertas das rotinas">
          {alertas.slice(0, 20).map((a) => <li key={a.id}><b>{a.titulo}</b> <small>· {a.rotina} · {quando(a.quando)}</small><br />{a.detalhe}{" "}{!a.lido && <button type="button" className="ghost" onClick={() => { const l = alertas.map((x) => (x.id === a.id ? { ...x, lido: true } : x)); gravarAlertas(l); setAlertas(l); }}>Marcar como lido</button>}</li>)}
        </ul>
      )}
    </section>
  );
}
