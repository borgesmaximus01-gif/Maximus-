"use client";

import { useEffect, useRef, useState } from "react";
import { PROVEDORES, SEM_CHAVE, lerCerebro, type ProvedorId } from "@/lib/cerebroia";
import { conversarEmFluxo } from "@/lib/chatclient";
import { atualizarCatalogo, catalogoVelho, escolherAuto, lerCatalogoSalvo, vivosOrdenados, type CatalogoSalvo } from "@/lib/catalogoVivo";
import { forca, porte } from "@/lib/modelos";
import { MAX_MEMBROS, cabecalhoDoConselho, comIaAberta, lerConselho, montarCompleto, removerConselho, salvarConselho, type Chaves, type Membro } from "@/lib/conselho";
import { enderecoAtual, resumoHardware, sondarNo } from "@/lib/kaggle";
import { REGIMES, ROTULO_REGIME, lerRegime, salvarRegime, type Regime } from "@/lib/regime";
import { QUESTOES, acertou, custoEstimado, pergunta, type Placar } from "@/lib/bateria";

const IDS = Object.keys(PROVEDORES) as ProvedorId[];
const CHAVE_OK = /^[\x21-\x7e]{8,200}$/;
const igual = (a: Membro, b: Membro) => a.p === b.p && a.m === b.m;

/**
 * Conselho de IAs: o usuário cola uma chave grátis por provedor e escolhe quais modelos entram.
 * Eles respondem juntos e o juiz (o principal) escreve a resposta final. Vale para o chat, os agentes e o Estúdio 3D.
 */
export default function ConselhoIA({ onToast }: { onToast: (m: string) => void }) {
  const [salvo, setSalvo] = useState(false);
  const [chaves, setChaves] = useState<Chaves>({});
  const [novas, setNovas] = useState<Partial<Record<ProvedorId, string>>>({});
  const [membros, setMembros] = useState<Membro[]>([]);
  const [juiz, setJuiz] = useState<Membro | undefined>();
  const [sempre, setSempre] = useState(false);
  const [debate, setDebate] = useState(false);
  const [regime, setRegime] = useState<Regime>("inteligente");
  useEffect(() => setRegime(lerRegime()), []);
  const [rotear, setRotear] = useState(true);
  const [auto, setAuto] = useState(false);
  const [catalogo, setCatalogo] = useState<CatalogoSalvo | null>(null);
  const [pesquisando, setPesquisando] = useState(false);
  const [nq, setNq] = useState(5);
  const [conf, setConf] = useState(false);
  const [bat, setBat] = useState<{ fazendo: boolean; passo: string; placar: Placar[] }>({ fazendo: false, passo: "", placar: [] });
  const parar = useRef<AbortController | null>(null);
  type Diag = { chave: string; nome: string; estado: "testando" | "ok" | "falhou"; ms: number; motivo: string };
  const [diag, setDiag] = useState<Diag[]>([]);
  const [diagRodando, setDiagRodando] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [testando, setTestando] = useState(false);

  useEffect(() => {
    const c = lerConselho();
    if (c) {
      setSalvo(true);
      setChaves(c.chaves);
      setMembros(c.membros);
      setJuiz(c.juiz);
      setSempre(c.sempre);
      setDebate(Boolean(c.debate));
      setRotear(c.rotear ?? false);
      setAuto(Boolean(c.auto));
      setCatalogo(lerCatalogoSalvo());
      return;
    }
    // quem já colou a chave do "Cérebro de IA" não precisa colar de novo
    const v1 = lerCerebro();
    if (v1) {
      setChaves({ [v1.provedor]: v1.chave });
      setMembros([{ p: v1.provedor, m: v1.modelo }]);
    }
  }, []);

  const chavesTodas: Chaves = { ...chaves, aberta: SEM_CHAVE };
  for (const id of IDS) {
    const n = novas[id]?.trim();
    if (n && CHAVE_OK.test(n)) chavesTodas[id] = n;
  }
  const entram = membros.filter((m) => chavesTodas[m.p]);
  const juizAtual = juiz && entram.some((m) => igual(m, juiz)) ? juiz : entram[0];
  /** Modelos que o catálogo vivo achou e que ainda não estão nas sugestões fixas: os 6 mais fortes do provedor, mais os já escolhidos. */
  const extrasVivos = (id: ProvedorId) => {
    const fixos = new Set<string>(PROVEDORES[id].sugestoes.map((x) => x.id));
    const vivos = vivosOrdenados(catalogo, new Set([id])).map((x) => x.m);
    const escolhidos = membros.filter((m) => m.p === id).map((m) => m.m);
    return [...new Set([...vivos.slice(0, 6), ...escolhidos])]
      .filter((m) => !fixos.has(m) && forca(m) !== -Infinity)
      .map((m) => ({ id: m, rotulo: m.split("/").pop() ?? m, params: `${porte(m) >= 1000 ? `${(porte(m) / 1000).toFixed(1).replace(".0", "")}T` : `${porte(m)}B`} · achado agora`, principal: false }));
  };
  const alterna = (m: Membro) =>
    setMembros((ms) => (ms.some((x) => igual(x, m)) ? ms.filter((x) => !igual(x, m)) : ms.length >= MAX_MEMBROS ? ms : [...ms, m]));

  /** Pergunta a cada provedor com chave o que ele oferece agora e, se a opção estiver ligada, já põe no conselho os melhores novos. */
  const pesquisar = async (silencioso = false) => {
    const c = lerConselho();
    const usar = c ? c.chaves : chavesTodas;
    if (!Object.keys(usar).length) return setMsg("Cole ao menos uma chave para pesquisar os modelos.");
    setPesquisando(true);
    try {
      const r = await atualizarCatalogo(usar);
      setCatalogo(r.catalogo);
      let extra = "";
      if (c?.auto && r.novos.length) {
        const livres = Math.max(0, MAX_MEMBROS - c.membros.length);
        const entram = r.novos.filter((n) => usar[n.p] && !c.membros.some((m) => igual(m, { p: n.p, m: n.m }))).slice(0, livres);
        if (entram.length && salvarConselho({ ...c, membros: [...c.membros, ...entram] })) {
          setMembros([...c.membros, ...entram]);
          extra = ` ${entram.length} entraram no conselho sozinhos: ${entram.map((x) => x.m.split("/").pop()).join(", ")}.`;
        }
      }
      const total = Object.values(r.catalogo.por).reduce((n, l) => n + (l?.length ?? 0), 0);
      const msg = `Catálogo atualizado: ${total} modelos de chat nos provedores com chave; ${r.novos.length} novo(s) desde a última vez.${extra}${r.falhas.length ? ` Não consegui listar: ${r.falhas.join(", ")}.` : ""}`;
      if (silencioso) onToast(msg);
      else {
        setOk(true);
        setMsg(msg);
      }
    } catch {
      if (!silencioso) setMsg("Não consegui pesquisar os modelos agora.");
    }
    setPesquisando(false);
  };

  // Atualização automática: ao abrir, se o catálogo tem mais de um dia e a opção está ligada, pesquisa sozinho.
  useEffect(() => {
    const c = lerConselho();
    if (c?.auto && catalogoVelho(lerCatalogoSalvo())) void pesquisar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [no, setNo] = useState("");
  /** Mostra o que o nó Kaggle mede de si (nunca soma com outros nós). Se o endereço mudou e o registro está ligado, busca o novo. */
  const testarNo = async () => {
    let chave = novas.kaggle?.trim() || chaves.kaggle || "";
    if (!chave) return setNo("Cole ENDEREÇO|TOKEN do nó primeiro.");
    setNo("Chamando o nó…");
    let e = await sondarNo(chave);
    if (!e.vivo) {
      const nova = await enderecoAtual(chave);
      if (nova) {
        chave = nova;
        e = await sondarNo(nova);
        if (e.vivo) {
          setNovas((n) => ({ ...n, kaggle: nova }));
          setNo("O endereço tinha mudado; usei o novo do registro. Salve o conselho para guardar. ");
        }
      }
    }
    if (!e.vivo) return setNo("O nó não respondeu: a sessão do Kaggle pode ter caído ou o endereço/token estar errado. O conselho segue com os outros modelos. Rode o notebook de novo e cole o endereço novo.");
    setNo((m) => `${m.startsWith("O endereço") ? m : ""}Nó vivo: ${e.modelo ?? "modelo"} via ${e.backend ?? "?"}. ${e.hardware ? resumoHardware(e.hardware) : ""}${e.sessao_s !== undefined ? ` Sessão ligada há ${Math.round(e.sessao_s / 60)} min (teto do nó: ${e.sessao_max_h ?? "?"} h).` : ""}`);
  };

  const testar = async () => {
    setTestando(true);
    setMsg("");
    setOk(false);
    let vozes = 0;
    try {
      const r = await conversarEmFluxo({ mode: "jarvis", messages: [{ role: "user", content: "Por que o céu é azul? Explique em uma frase." }] }, { voz: () => void vozes++ });
      if (r.source === "llm") {
        setOk(true);
        setMsg(`Funcionou${vozes ? `: ${vozes} ${vozes === 1 ? "IA respondeu" : "IAs responderam"} e o juiz uniu tudo` : ""}. Resposta: “${r.text.slice(0, 90)}”.${r.aviso ? ` Atenção: ${r.aviso}` : ""}`);
      } else setMsg(r.aviso ?? "Nenhum modelo respondeu. Confira as chaves e os nomes dos modelos.");
    } catch {
      setMsg("Não consegui falar com o servidor do MAXIMUS.");
    }
    setTestando(false);
  };

  /** Pergunta "ok" a cada modelo sozinho: mostra quais respondem de verdade (nomes mudam e planos grátis caem). */
  const testarCada = async () => {
    const c = lerConselho();
    if (!c) return;
    const lista = c.membros.filter((m) => c.chaves[m.p]);
    setDiagRodando(true);
    const ctrl = new AbortController();
    parar.current = ctrl;
    const linhas: Diag[] = lista.map((m) => ({ chave: `${m.p}|${m.m}`, nome: m.m.split("/").pop() ?? m.m, estado: "testando", ms: 0, motivo: "" }));
    setDiag([...linhas]);
    try {
      for (const [i, m] of lista.entries()) {
        const t0 = performance.now();
        try {
          const r = await conversarEmFluxo({ mode: "jarvis", messages: [{ role: "user", content: "Responda apenas com a palavra: ok" }] }, {}, ctrl.signal, cabecalhoDoConselho(c, { membros: [m], juiz: m }));
          linhas[i] = { ...linhas[i], estado: r.source === "llm" ? "ok" : "falhou", ms: performance.now() - t0, motivo: r.source === "llm" ? "" : r.aviso ?? "sem resposta" };
        } catch {
          if (ctrl.signal.aborted) break;
          linhas[i] = { ...linhas[i], estado: "falhou", ms: performance.now() - t0, motivo: "não consegui falar com o servidor" };
        }
        setDiag([...linhas]);
        await new Promise((ok) => setTimeout(ok, 3500)); // o servidor aceita ~20 pedidos por minuto
      }
    } finally {
      setDiagRodando(false);
    }
  };
  const tirarQueFalharam = () => {
    const c = lerConselho();
    if (!c) return;
    const falhou = new Set(diag.filter((d) => d.estado === "falhou").map((d) => d.chave));
    const restam = c.membros.filter((m) => !falhou.has(`${m.p}|${m.m}`));
    if (!restam.length) return setMsg("Todos falharam: confira as chaves antes de tirar os modelos.");
    const j = c.juiz && restam.some((m) => m.p === c.juiz!.p && m.m === c.juiz!.m) ? c.juiz : restam[0];
    if (!salvarConselho({ ...c, membros: restam, juiz: j })) return;
    setMembros(restam);
    setJuiz(j);
    setDiag([]);
    onToast(`${falhou.size} modelo(s) saíram do conselho.`);
  };

  /** Bateria: as mesmas perguntas ao juiz sozinho e ao conselho; confere cada resposta por máquina. */
  const rodarBateria = async () => {
    const c = lerConselho();
    if (!c) return;
    setConf(false);
    const ctrl = new AbortController();
    parar.current = ctrl;
    const juiz = c.juiz ?? c.membros[0];
    const configs = [
      { rotulo: `Juiz sozinho (${juiz.m.split("/").pop()})`, cab: cabecalhoDoConselho(c, { membros: [juiz], juiz }) },
      { rotulo: `Conselho (${c.membros.length} modelos${c.debate ? ", com debate" : ""})`, cab: cabecalhoDoConselho(c, { sempre: true }) },
    ];
    const placar: Placar[] = configs.map((x) => ({ rotulo: x.rotulo, acertos: 0, total: 0, semResposta: 0, msMedio: 0 }));
    const soma = [0, 0];
    setBat({ fazendo: true, passo: "", placar: [...placar] });
    try {
      for (const [i, q] of QUESTOES.slice(0, nq).entries()) {
        for (const [k, cfg] of configs.entries()) {
          if (ctrl.signal.aborted) throw new Error("parado");
          setBat((b) => ({ ...b, passo: `Pergunta ${i + 1} de ${nq}: ${cfg.rotulo}` }));
          const t0 = performance.now();
          try {
            const r = await conversarEmFluxo({ mode: "jarvis", messages: [{ role: "user", content: pergunta(q) }] }, {}, ctrl.signal, cfg.cab);
            placar[k].total++;
            soma[k] += performance.now() - t0;
            if (r.source !== "llm") placar[k].semResposta++;
            else if (acertou(q, r.text)) placar[k].acertos++;
          } catch (e) {
            if (ctrl.signal.aborted) throw e;
            placar[k].total++;
            placar[k].semResposta++;
          }
          placar[k].msMedio = Math.round(soma[k] / Math.max(1, placar[k].total));
          setBat((b) => ({ ...b, placar: placar.map((p) => ({ ...p })) }));
          await new Promise((ok) => setTimeout(ok, 3500)); // o servidor aceita ~20 pedidos por minuto
        }
      }
      setBat((b) => ({ ...b, fazendo: false, passo: "Pronto." }));
    } catch {
      setBat((b) => ({ ...b, fazendo: false, passo: "Parado." }));
    }
  };

  const ligarAberta = () => {
    const c = comIaAberta(lerConselho());
    if (!salvarConselho(c)) return setMsg("Não consegui guardar a configuração neste navegador.");
    setChaves(c.chaves);
    setMembros(c.membros);
    setJuiz(c.juiz);
    setSalvo(true);
    onToast("IA aberta ligada. Testando…");
    void testar();
  };

  const salvar = () => {
    if (!entram.length) return setMsg("Cole ao menos uma chave e marque ao menos um modelo dela.");
    const usadas: Chaves = {};
    for (const m of entram) usadas[m.p] = chavesTodas[m.p];
    const j = juiz && entram.some((m) => igual(m, juiz)) ? juiz : entram[0];
    if (!salvarConselho({ chaves: usadas, membros: entram, juiz: j, sempre, debate, rotear, auto })) return setMsg("Dados fora do formato: confira as chaves e os nomes dos modelos.");
    setChaves(usadas);
    setNovas({});
    setMembros(entram);
    setJuiz(j);
    setSalvo(true);
    onToast("Conselho de IAs salvo neste aparelho.");
    void testar();
  };

  return (
    <article id="conselho-ia" className={`cartao-conexao ${salvo ? "ligado" : "desligado"}`}>
      <header>
        <h3>Conselho de IAs</h3>
        <span className="selo">{salvo ? `Conectado (${membros.length})` : "Desconectado"}</span>
      </header>
      <p>
        Junte vários modelos (Nemotron 3 Ultra, Kimi, Ling de 1 trilhão, GPT-OSS, Gemini, Qwen, Mistral) como se fossem um só. Eles respondem à mesma pergunta ao mesmo tempo e o juiz, o primeiro modelo, confere o que divergir e escreve uma resposta única. Vale para o chat, para as ordens aos agentes e para o Estúdio 3D. Cada provedor pede só uma conta grátis, sem cartão.
      </p>
      <div className="linha-form">
        <button type="button" className="ask" onClick={ligarAberta}>Ligar a IA aberta agora (sem chave)</button>
        <span className="note">Um toque e o MAXIMUS passa a pensar em qualquer assunto, não só em contas. É um serviço aberto de terceiros: pode ficar lento e o que você pergunta passa por ele. Para os modelos grandes (Nemotron, GPT-OSS 120B, Kimi e Ling de 1 trilhão), cole abaixo a sua chave grátis da NVIDIA ou do OpenRouter e toque em “Montar conselho completo”.</span>
      </div>
      <div className="grupo-conselho">
        {IDS.map((id) => {
          const P = PROVEDORES[id];
          const tem = Boolean(chavesTodas[id]);
          const semChave = "semChave" in P;
          return (
            <section key={id} aria-label={P.nome}>
              <div className="linha-form">
                {semChave ? (
                  <p className="rotulo-prov">{P.nome}: não pede chave. Marque abaixo para incluir no conselho.</p>
                ) : (
                <>
                <label className="rotulo-prov" htmlFor={`chave-${id}`}>
                  {P.nome} <a href={P.onde} target="_blank" rel="noopener noreferrer">criar chave grátis</a>
                </label>
                <input id={`chave-${id}`} type="password" value={novas[id] ?? ""} onChange={(e) => setNovas((n) => ({ ...n, [id]: e.target.value }))} placeholder={chaves[id] ? "Chave salva (cole outra para trocar)" : ("dica" in P ? P.dica : "Chave da API")} autoComplete="off" spellCheck={false} />
                </>
                )}
              </div>
              {id === "kaggle" && tem && (
                <p className="nota">
                  <button type="button" className="ask" onClick={() => void testarNo()}>Testar o nó Kaggle</button> {no}
                </p>
              )}
              {tem && (
                <div className="chips-modelo" role="group" aria-label={`Modelos de ${P.nome}`}>
                  {[...P.sugestoes, ...extrasVivos(id)].map((m) => {
                    const on = membros.some((x) => igual(x, { p: id, m: m.id }));
                    return (
                      <button key={m.id} type="button" className={`chip-modelo${on ? " ativo" : ""}${m.principal ? " principal" : ""}`} aria-pressed={on} onClick={() => alterna({ p: id, m: m.id })}>
                        <b>{m.rotulo}</b>
                        <span>{m.params}</span>
                        {on && juizAtual && igual(juizAtual, { p: id, m: m.id }) ? <em>juiz</em> : m.principal ? <em>principal</em> : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>
      <div className="linha-form">
        <button type="button" className="ask" onClick={() => setMembros(montarCompleto(chavesTodas))} disabled={!Object.keys(chavesTodas).length}>
          Montar conselho completo
        </button>
        <button type="button" className="ask" onClick={() => void pesquisar()} disabled={pesquisando || !Object.keys(chavesTodas).length}>
          {pesquisando ? "Pesquisando…" : "Pesquisar modelos novos agora"}
        </button>
        <button type="button" className="ask" onClick={() => { const a = escolherAuto(catalogo, chavesTodas, MAX_MEMBROS); if (a.length) setMembros(a); else setMsg("Pesquise os modelos primeiro: o catálogo ainda está vazio."); }} disabled={!catalogo}>
          Montar pelo catálogo (os mais fortes, sem repetir família)
        </button>
        <select aria-label="Juiz do conselho" value={juiz ? `${juiz.p}|${juiz.m}` : ""} onChange={(e) => setJuiz(entram.find((m) => `${m.p}|${m.m}` === e.target.value))}>
          <option value="">Juiz: o primeiro da lista</option>
          {entram.map((m) => (
            <option key={`${m.p}|${m.m}`} value={`${m.p}|${m.m}`}>
              Juiz: {m.m.split("/").pop()}
            </option>
          ))}
        </select>
        <label className="field">
          <span>Regime de raciocínio</span>
          <select value={regime} onChange={(e) => { const r = e.target.value as Regime; setRegime(r); salvarRegime(r); }}>
            {REGIMES.map((r) => (<option key={r} value={r}>{ROTULO_REGIME[r].nome}</option>))}
          </select>
          <small className="note">{ROTULO_REGIME[regime].texto} Vale também para o conselho do servidor.</small>
        </label>
        <label className="marca">
          <input type="checkbox" checked={debate} onChange={(e) => setDebate(e.target.checked)} /> Debate: depois da primeira rodada, cada modelo lê os outros e revisa a própria resposta antes do juiz (pensam juntos; dobra as chamadas)
        </label>
        <label className="marca">
          <input type="checkbox" checked={rotear} onChange={(e) => setRotear(e.target.checked)} /> Roteamento por tarefa: em código, contas e textos o MAXIMUS chama as {4} vozes que melhor servem àquela pergunta; as outras ficam de reserva
        </label>
        <label className="marca">
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Adicionar sozinho os melhores modelos grátis novos (pesquisa a cada 24 h ao abrir esta tela)
        </label>
        <label className="marca">
          <input type="checkbox" checked={sempre} onChange={(e) => setSempre(e.target.checked)} /> Reunir o conselho em toda mensagem (gasta mais do limite grátis)
        </label>
      </div>
      <p className="note">{entram.length} {entram.length === 1 ? "modelo escolhido" : "modelos escolhidos"} (máximo {MAX_MEMBROS}). {catalogo ? `Catálogo pesquisado em ${new Date(catalogo.em).toLocaleString("pt-BR")}.` : "Catálogo ainda não pesquisado."} Se uma voz cair (limite grátis, modelo fora do ar), uma reserva do mesmo provedor assume e a troca aparece em “Como pensei”. Sem a opção acima, o conselho só se reúne em perguntas que pedem raciocínio; conversa curta vai direto ao juiz.</p>
      <div className="linha-form">
        <button type="button" className="ask" disabled={testando} onClick={salvar}>
          {testando ? "Testando…" : "Salvar e testar"}
        </button>
        {salvo && (
          <button
            type="button"
            className="ask"
            onClick={() => {
              removerConselho();
              setSalvo(false);
              setChaves({});
              setMembros([]);
              setJuiz(undefined);
              setMsg("");
              onToast("Conselho de IAs removido deste aparelho.");
            }}
          >
            Remover
          </button>
        )}
      </div>
      {msg && <p className={ok ? "note" : "erro"} role={ok ? "status" : "alert"}>{msg}</p>}
      {salvo && (
        <div className="bateria">
          <h4>Testar cada modelo</h4>
          <p className="note">Pergunta “ok” a cada modelo sozinho e mostra quais respondem de verdade agora. Os nomes dos modelos mudam e os planos grátis caem; assim você tira do conselho os que não funcionam (um modelo parado só atrasa os outros).</p>
          <div className="linha-form">
            <button type="button" className="ask" disabled={diagRodando || bat.fazendo} onClick={() => void testarCada()}>{diagRodando ? "Testando…" : `Testar os ${membros.length} modelos`}</button>
            {diag.some((d) => d.estado === "falhou") && !diagRodando && <button type="button" className="ask" onClick={tirarQueFalharam}>Tirar os que falharam</button>}
          </div>
          {diag.length > 0 && (
            <ul className="diag" aria-label="Resultado por modelo">
              {diag.map((d) => (
                <li key={d.chave} className={d.estado}>
                  <b>{d.nome}</b> {d.estado === "testando" ? "testando…" : d.estado === "ok" ? `respondeu em ${(d.ms / 1000).toFixed(1)} s` : `falhou: ${d.motivo}`}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {salvo && (
        <div className="bateria">
          <h4>Bateria de testes</h4>
          <p className="note">Faz as mesmas perguntas (contas, lógica, fatos) ao juiz sozinho e ao conselho e confere as respostas por máquina, para você ver se juntar os modelos melhora mesmo. Usa as suas chaves e o limite grátis.</p>
          <div className="linha-form">
            <select aria-label="Quantas perguntas" value={nq} onChange={(e) => setNq(Number(e.target.value))} disabled={bat.fazendo}>
              {[3, 5, 8].map((n) => <option key={n} value={n}>{n} perguntas</option>)}
            </select>
            {!bat.fazendo && !conf && <button type="button" className="ask" onClick={() => setConf(true)}>Rodar bateria</button>}
            {conf && !bat.fazendo && (
              <>
                <button type="button" className="ask" onClick={() => void rodarBateria()}>Confirmar: gasta ~{custoEstimado(nq, membros.length, debate)} chamadas dos provedores</button>
                <button type="button" className="ask" onClick={() => setConf(false)}>Cancelar</button>
              </>
            )}
            {bat.fazendo && <button type="button" className="ask" onClick={() => parar.current?.abort()}>Parar</button>}
          </div>
          {bat.passo && <p className="note" role="status">{bat.passo}</p>}
          {bat.placar.some((p) => p.total) && (
            <table className="placar">
              <caption>Resultado (acertos no formato conferível)</caption>
              <thead><tr><th scope="col">Quem respondeu</th><th scope="col">Acertos</th><th scope="col">Sem resposta</th><th scope="col">Tempo médio</th></tr></thead>
              <tbody>
                {bat.placar.map((p) => (
                  <tr key={p.rotulo}><th scope="row">{p.rotulo}</th><td>{p.acertos} de {p.total}</td><td>{p.semResposta}</td><td>{(p.msMedio / 1000).toFixed(1)} s</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <p className="note">As chaves ficam só neste navegador: não entram no backup nem no cofre, e o servidor do MAXIMUS só as repassa a cada provedor, sem guardar. Cada pergunta difícil faz uma chamada por modelo mais a do juiz, então o limite diário grátis dos provedores acaba mais rápido; se um modelo falhar, o conselho segue com os outros.</p>
    </article>
  );
}
