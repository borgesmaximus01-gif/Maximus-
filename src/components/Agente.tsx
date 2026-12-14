"use client";

import { desempenho, escolher, lerGlobaisOff, lerSkills } from "@/lib/skills/catalogo";
import { lerProjetosArmazenados } from "@/lib/extensoes/armazem";
import { estimarTokens } from "@/lib/telemetria/telemetria";
import ExecutorPainel from "./ExecutorPainel";
import OrquestradorPainel from "./OrquestradorPainel";
import Extensoes from "./Extensoes";
import { gravar as gravarMem, ler as lerMem, podarExpirados } from "@/lib/memoriaMax";
import { adicionarTrace, avaliarAutomatico, gravarTraces, lerTraces } from "@/lib/aprendizado/traces";
import { lembrarDaConversa, paraPromptRecuperado, recuperar } from "@/lib/memoriaInteligente";
import { extensoesParaEnvio } from "@/lib/extensoes/envio";
import { useRef, useState } from "react";
import { cabecalhosIA } from "@/lib/conselho";
import { SKILLS } from "@/lib/agente/skills";
import { FERRAMENTAS_META } from "@/lib/agente/meta";
import { ChamadaFerramenta, GrupoChamadas } from "./ChamadaFerramenta";
import { AUXILIARES_LISTA, ESPECIALISTAS, perfilDe } from "@/lib/agente/especialistas";
import { exportarJson, exportarMarkdown, lerDiario, limparDiario, registrar, type Entrada } from "@/lib/agente/diario";
import Markdown from "./Markdown";
import css from "./Agente.module.css";

type Passo = { n: number; ferramenta: string; args: Record<string, unknown>; pensamento?: string; ok?: boolean; resultado?: string };
type Arq = { caminho: string; fonte: string };

const EXT = /\.(?:[mc]?[jt]sx?|py|html?|csv|tsv|json|xml|txt|md|markdown)$/i;
const MAX_ARQ = 80_000;
const MAX_ARQS = 30;
const EXEMPLOS = ["Qual a versão mais recente do pacote zod e que licença ele usa?", "Compare duas fontes sobre jejum intermitente e cite os endereços.", "Analise os arquivos que enviei: o que muda se eu alterar o arquivo principal?"];

export default function Agente() {
  const [pedido, setPedido] = useState("");
  const [skill, setSkill] = useState("");
  const [agente, setAgente] = useState("max");
  const [arqs, setArqs] = useState<Arq[]>([]);
  const [passos, setPassos] = useState<Passo[]>([]);
  const [resposta, setResposta] = useState("");
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [rodando, setRodando] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  const [diario, setDiario] = useState<Entrada[]>(() => lerDiario());
  const trocarAgente = (id: string) => {
    setAgente(id);
    setDiario(lerDiario(undefined, id));
    setPassos([]);
    setResposta("");
    setErro("");
  };
  const baixar = (json = false) => {
    const url = URL.createObjectURL(new Blob([json ? exportarJson(diario, agente) : exportarMarkdown(diario)], { type: json ? "application/json" : "text/markdown" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `diario-${agente}.${json ? "json" : "md"}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  async function enviarArquivos(lista: FileList | null) {
    if (!lista) return;
    const novos: Arq[] = [];
    const ignorados: string[] = [];
    for (const f of Array.from(lista)) {
      if (!EXT.test(f.name) || f.size > MAX_ARQ * 2) {
        ignorados.push(f.name);
        continue;
      }
      const caminho = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      novos.push({ caminho: caminho.slice(0, 200), fonte: (await f.text()).slice(0, MAX_ARQ) });
    }
    setArqs((a) => [...a, ...novos].slice(0, MAX_ARQS));
    setAviso(ignorados.length ? `Ignorei ${ignorados.length} arquivo(s) de tipo não suportado ou grande demais: ${ignorados.slice(0, 3).join(", ")}${ignorados.length > 3 ? "…" : ""}` : "");
  }

  async function rodar() {
    if (rodando || pedido.trim().length < 2) return;
    setRodando(true);
    setErro("");
    setResposta("");
    setPassos([]);
    ctrl.current = new AbortController();
    const reg = { passos: [] as Entrada["passos"], resposta: "", parou: undefined as string | undefined, erro: undefined as string | undefined };
    // Memória: o que o Max já sabe e combina com o pedido segue junto (só memória deste agente e as gerais).
    const t0 = Date.now();
    const projAtivo = (() => { try { const pj = lerProjetosArmazenados(); return pj.itens.find((x) => x.id === pj.ativo)?.id; } catch { return undefined; } })();
    const escolhidas = escolher(pedido.trim(), lerSkills(), { agente, projetoId: projAtivo, desativadasGlobais: lerGlobaisOff(), desempenho: desempenho(lerTraces()) });
    const extrasSkills = escolhidas.filter((x) => x.escopo !== "global").map(({ id, nome, instrucoes }) => ({ id, nome, instrucoes }));
    const memoria = paraPromptRecuperado(recuperar(podarExpirados(lerMem()), pedido.trim(), { leitor: agente, max: 4 })).map(({ titulo, trecho }) => ({ titulo, trecho }));
    try {
      const res = await fetch("/api/agente", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...cabecalhosIA() },
        body: JSON.stringify({ pedido: pedido.trim(), agente, ...(skill ? { skill } : {}), ...(arqs.length ? { arquivos: arqs } : {}), ...(memoria.length ? { memoria } : {}), ...(extrasSkills.length ? { skillsExtras: extrasSkills } : {}), ...extensoesParaEnvio() }),
        credentials: "same-origin",
        signal: ctrl.current.signal,
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => ({}))) as { error?: unknown };
        throw new Error(typeof j.error === "string" ? j.error : "Não consegui falar com o agente.");
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let resto = "";
      let terminou = false;
      const trata = (linha: string) => {
        if (!linha.trim()) return;
        let e: Record<string, unknown>;
        try {
          e = JSON.parse(linha);
        } catch {
          return;
        }
        if (e.t === "passo" && typeof e.n === "number" && typeof e.ferramenta === "string") reg.passos.push({ ferramenta: e.ferramenta as string, args: (e.args as Record<string, unknown>) ?? {}, pensamento: typeof e.pensamento === "string" ? e.pensamento : undefined }), setPassos((p) => [...p, { n: e.n as number, ferramenta: e.ferramenta as string, args: (e.args as Record<string, unknown>) ?? {}, pensamento: typeof e.pensamento === "string" ? e.pensamento : undefined }]);
        else if (e.t === "obs" && typeof e.n === "number") (Object.assign(reg.passos[(e.n as number) - 1] ?? {}, { ok: e.ok === true, resultado: String(e.texto ?? "") }), setPassos)((p) => p.map((x) => (x.n === e.n ? { ...x, ok: e.ok === true, resultado: String(e.texto ?? "") } : x)));
        else if (e.t === "fim" && typeof e.texto === "string") {
          terminou = true;
          setResposta(e.texto);
          reg.resposta = e.texto;
          if (typeof e.parou === "string") reg.parou = e.parou;
          if (e.parou) setAviso(e.parou === "limite" ? "O agente chegou ao limite de passos; a resposta pode estar incompleta." : "O agente ficou repetindo uma ferramenta e foi parado.");
        } else if (e.t === "erro" && typeof e.erro === "string") {
          terminou = true;
          setErro(e.erro);
          reg.erro = e.erro;
        }
      };
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        resto += dec.decode(value, { stream: true });
        let i: number;
        while ((i = resto.indexOf("\n")) >= 0) {
          trata(resto.slice(0, i));
          resto = resto.slice(i + 1);
        }
      }
      trata(resto);
      if (!terminou) setErro("A conexão caiu antes do fim da resposta.");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setErro((e as Error).message || "Não consegui falar com o agente.");
    } finally {
      if (reg.resposta || reg.erro) {
        try {
          const fer = reg.passos.map((p) => ({ nome: p.ferramenta.slice(0, 40), ok: p.ok === true }));
          gravarTraces(adicionarTrace(lerTraces(), { origem: "agente", agente, tarefa: "geral", pedido: pedido.trim(), modelos: [], caiu: [], ferramentas: fer, ms: Date.now() - t0, tok: { e: estimarTokens(pedido), s: estimarTokens(reg.resposta) }, ...(escolhidas.length ? { skills: escolhidas.map((x) => x.id).slice(0, 4) } : {}), auto: avaliarAutomatico({ pedido: pedido.trim(), resposta: reg.resposta, erro: !!reg.erro, parou: reg.parou as "limite" | "repeticao" | undefined, ferramentas: fer }) }));
        } catch {
          /* sem armazenamento */
        }
      }
      if (reg.resposta) {
        try {
          const r = lembrarDaConversa(podarExpirados(lerMem()), pedido.trim(), reg.resposta);
          if (r.resultados.length) gravarMem(r.itens);
        } catch {
          /* memória indisponível: o diário do agente continua valendo */
        }
      }
      if (reg.resposta || reg.erro) setDiario(registrar({ id: `${Date.now().toString(36)}`, quando: new Date().toLocaleString("pt-BR"), pedido: pedido.trim(), skill: skill || undefined, ...reg }, undefined, agente));
      setRodando(false);
    }
  }

  return (
    <div className={`panel ${css.painel}`} role="tabpanel">
      <p className="lead">
        O Max usa ferramentas de verdade antes de responder: calcula, busca na Wikipédia, lê páginas e repositórios públicos, consulta pacotes do npm, analisa a estrutura de código e converte arquivos em Markdown. Ele só lê e calcula: não altera nada no seu computador. Precisa de uma IA ligada em Conexões.
      </p>
      <Extensoes />
      <OrquestradorPainel />
      <ExecutorPainel />
      <ul className={css.ferrs} aria-label="Ferramentas deste especialista">
        {FERRAMENTAS_META.filter((f) => perfilDe(agente).ferramentas.includes(f.nome)).map((f) => (
          <li key={f.nome} title={f.descricao}>{f.nome}</li>
        ))}
      </ul>

      <label className="field">
        Pedido
        <textarea className={css.texto} value={pedido} onChange={(e) => setPedido(e.target.value)} maxLength={4000} placeholder="O que você quer que o Max descubra, calcule ou analise?" aria-label="Pedido para o agente" />
      </label>
      <div className="ideas-row" aria-label="Exemplos">
        {EXEMPLOS.map((x) => (
          <button key={x} type="button" onClick={() => setPedido(x)}>{x}</button>
        ))}
      </div>

      <div className={css.linha}>
        <label className="field">
          Especialista
          <select className={css.sel} value={agente} onChange={(e) => trocarAgente(e.target.value)}>
            {ESPECIALISTAS.map((x) => (
              <option key={x.id} value={x.id}>{x.nome} ({x.area})</option>
            ))}
            <optgroup label="Auxiliares (rascunho para o superior)">
              {AUXILIARES_LISTA.map((x) => (
                <option key={x.id} value={x.id}>{x.nome} → {x.superior}</option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className="field">
          Método
          <select className={css.sel} value={skill} onChange={(e) => setSkill(e.target.value)}>
            <option value="">Automático</option>
            {SKILLS.map((s) => (
              <option key={s.id} value={s.id}>{s.nome}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Arquivos (código, HTML, CSV, JSON, texto)
          <input type="file" multiple accept=".js,.jsx,.ts,.tsx,.mjs,.cjs,.py,.html,.htm,.csv,.tsv,.json,.xml,.txt,.md" onChange={(e) => void enviarArquivos(e.target.files)} />
        </label>
        <button type="button" className="ask" onClick={() => void rodar()} disabled={rodando || pedido.trim().length < 2}>
          {rodando ? "Trabalhando…" : "Executar"}
        </button>
        {rodando && (
          <button type="button" onClick={() => ctrl.current?.abort()}>Cancelar</button>
        )}
      </div>
      {arqs.length > 0 && (
        <p className={css.arqs}>
          {arqs.length} arquivo(s) enviado(s) com o pedido: {arqs.slice(0, 5).map((a) => a.caminho).join(", ")}{arqs.length > 5 ? "…" : ""}{" "}
          <button type="button" onClick={() => setArqs([])}>Remover</button>
        </p>
      )}
      {aviso && <p className={css.aviso} role="status">{aviso}</p>}
      {erro && <p className={css.aviso} role="alert">{erro}</p>}

      {passos.length > 0 && (
        <div className={css.passos} aria-label="Passos do agente">
          <GrupoChamadas label={`Usou ${passos.length} ferramenta${passos.length > 1 ? "s" : ""}`} runningLabel="Usando ferramentas…">
            {passos.map((p) => (
              <ChamadaFerramenta
                key={p.n}
                name={p.ferramenta}
                summary={p.pensamento ? p.pensamento.slice(0, 160) : `Passo ${p.n}`}
                status={p.ok === undefined ? "running" : p.ok ? "success" : "error"}
                args={p.args}
                result={p.ok ? p.resultado : undefined}
                error={p.ok === false ? p.resultado || "A ferramenta falhou." : undefined}
                openOnError
              />
            ))}
          </GrupoChamadas>
        </div>
      )}
      {diario.length > 0 && (
        <details className={css.passo}>
          <summary>Diário de decisões ({diario.length})</summary>
          <p className={css.arqs}>Cada execução fica registrada só neste navegador: pedido, ferramentas escolhidas, resultado e resposta.</p>
          <div className={css.linha}>
            <button type="button" onClick={() => baixar()}>Baixar em Markdown</button>
            <button type="button" onClick={() => baixar(true)}>Baixar em JSON</button>
            <button type="button" onClick={() => (limparDiario(undefined, agente), setDiario([]))}>Apagar diário</button>
          </div>
          <ul className={css.passos}>
            {diario.slice(0, 8).map((d) => (
              <li key={d.id}>
                <strong>{d.quando}</strong>: {d.pedido.slice(0, 120)} ({d.passos.length} passo(s){d.erro ? ", erro" : ""})
              </li>
            ))}
          </ul>
        </details>
      )}
      {resposta && (
        <div className={css.resposta} aria-live="polite">
          <Markdown text={resposta} />
        </div>
      )}
    </div>
  );
}
