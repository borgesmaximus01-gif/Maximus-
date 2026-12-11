"use client";

import { useEffect, useState } from "react";
import { PROVEDORES, lerCerebro, type ProvedorId } from "@/lib/cerebroia";
import { conversarEmFluxo } from "@/lib/chatclient";
import { MAX_MEMBROS, lerConselho, montarCompleto, removerConselho, salvarConselho, type Chaves, type Membro } from "@/lib/conselho";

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
      return;
    }
    // quem já colou a chave do "Cérebro de IA" não precisa colar de novo
    const v1 = lerCerebro();
    if (v1) {
      setChaves({ [v1.provedor]: v1.chave });
      setMembros([{ p: v1.provedor, m: v1.modelo }]);
    }
  }, []);

  const chavesTodas: Chaves = { ...chaves };
  for (const id of IDS) {
    const n = novas[id]?.trim();
    if (n && CHAVE_OK.test(n)) chavesTodas[id] = n;
  }
  const entram = membros.filter((m) => chavesTodas[m.p]);
  const alterna = (m: Membro) =>
    setMembros((ms) => (ms.some((x) => igual(x, m)) ? ms.filter((x) => !igual(x, m)) : ms.length >= MAX_MEMBROS ? ms : [...ms, m]));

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

  const salvar = () => {
    if (!entram.length) return setMsg("Cole ao menos uma chave e marque ao menos um modelo dela.");
    const usadas: Chaves = {};
    for (const m of entram) usadas[m.p] = chavesTodas[m.p];
    const j = juiz && entram.some((m) => igual(m, juiz)) ? juiz : entram[0];
    if (!salvarConselho({ chaves: usadas, membros: entram, juiz: j, sempre })) return setMsg("Dados fora do formato: confira as chaves e os nomes dos modelos.");
    setChaves(usadas);
    setNovas({});
    setMembros(entram);
    setJuiz(j);
    setSalvo(true);
    onToast("Conselho de IAs salvo neste aparelho.");
    void testar();
  };

  return (
    <article className={`cartao-conexao ${salvo ? "ligado" : "desligado"}`}>
      <header>
        <h3>Conselho de IAs</h3>
        <span className="selo">{salvo ? `Conectado (${membros.length})` : "Desconectado"}</span>
      </header>
      <p>
        Junte vários modelos (Nemotron 3 Ultra, Kimi K2 e Ling de 1 trilhão, GPT-OSS, Gemini) como se fossem um só. Eles respondem à mesma pergunta ao mesmo tempo e o juiz, o primeiro modelo, confere o que divergir e escreve uma resposta única. Vale para o chat, para as ordens aos agentes e para o Estúdio 3D. Cada provedor pede só uma conta grátis, sem cartão.
      </p>
      <div className="grupo-conselho">
        {IDS.map((id) => {
          const P = PROVEDORES[id];
          const tem = Boolean(chavesTodas[id]);
          return (
            <section key={id} aria-label={P.nome}>
              <div className="linha-form">
                <label className="rotulo-prov" htmlFor={`chave-${id}`}>
                  {P.nome} <a href={P.onde} target="_blank" rel="noopener noreferrer">criar chave grátis</a>
                </label>
                <input id={`chave-${id}`} type="password" value={novas[id] ?? ""} onChange={(e) => setNovas((n) => ({ ...n, [id]: e.target.value }))} placeholder={chaves[id] ? "Chave salva (cole outra para trocar)" : "Chave da API"} autoComplete="off" spellCheck={false} />
              </div>
              {tem && (
                <div className="chips-modelo" role="group" aria-label={`Modelos de ${P.nome}`}>
                  {P.sugestoes.map((m) => {
                    const on = membros.some((x) => igual(x, { p: id, m: m.id }));
                    return (
                      <button key={m.id} type="button" className={`chip-modelo${on ? " ativo" : ""}${m.principal ? " principal" : ""}`} aria-pressed={on} onClick={() => alterna({ p: id, m: m.id })}>
                        <b>{m.rotulo}</b>
                        <span>{m.params}</span>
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
        <select aria-label="Juiz do conselho" value={juiz ? `${juiz.p}|${juiz.m}` : ""} onChange={(e) => setJuiz(entram.find((m) => `${m.p}|${m.m}` === e.target.value))}>
          <option value="">Juiz: o primeiro da lista</option>
          {entram.map((m) => (
            <option key={`${m.p}|${m.m}`} value={`${m.p}|${m.m}`}>
              Juiz: {m.m.split("/").pop()}
            </option>
          ))}
        </select>
        <label className="marca">
          <input type="checkbox" checked={sempre} onChange={(e) => setSempre(e.target.checked)} /> Reunir o conselho em toda mensagem (gasta mais do limite grátis)
        </label>
      </div>
      <p className="note">{entram.length} {entram.length === 1 ? "modelo escolhido" : "modelos escolhidos"} (máximo {MAX_MEMBROS}). Sem a opção acima, o conselho só se reúne em perguntas que pedem raciocínio; conversa curta vai direto ao juiz.</p>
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
      <p className="note">As chaves ficam só neste navegador: não entram no backup nem no cofre, e o servidor do MAXIMUS só as repassa a cada provedor, sem guardar. Cada pergunta difícil faz uma chamada por modelo mais a do juiz, então o limite diário grátis dos provedores acaba mais rápido; se um modelo falhar, o conselho segue com os outros.</p>
    </article>
  );
}
