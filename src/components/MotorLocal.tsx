"use client";

import { useEffect, useState } from "react";
import { guardarModelosLocais, lerCredMotor, lerPreferencia, PORTA_MOTOR, salvarCredMotor, salvarPreferencia, esquecerMotor, saudeMotor, testarNoMotor, type Preferencia, type SaudeMotor, type TesteMotor } from "@/lib/motorLocal";
import { chaveMetrica, gravarEvento } from "@/lib/nucleo/metricas";

/** Motor local: modelos no seu computador (Ollama, LM Studio, OpenJarvis) e DSPy. Mostra só o que o motor confirma. */
export default function MotorLocal() {
  const [token, setToken] = useState("");
  const [saude, setSaude] = useState<SaudeMotor | null>(null);
  const [testes, setTestes] = useState<TesteMotor[]>([]);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [pref, setPref] = useState<Preferencia>("local");
  useEffect(() => setPref(lerPreferencia()), []);

  const carregar = async () => {
    const c = lerCredMotor();
    if (!c) return;
    try {
      const sd = await saudeMotor(c);
      setSaude(sd);
      guardarModelosLocais(sd);
      setMsg("");
    } catch (e) {
      setSaude(null);
      setMsg((e as Error).message === "Failed to fetch" ? "Não achei o motor. Ele está rodando neste computador?" : (e as Error).message);
    }
  };
  useEffect(() => {
    void carregar();
  }, []);

  const testarTodos = async () => {
    const c = lerCredMotor();
    if (!c || !saude) return;
    setOcupado(true);
    const out: TesteMotor[] = [];
    try {
      for (const [prov, v] of Object.entries(saude.provedores)) for (const m of (v.modelos ?? []).slice(0, 3)) {
        const t = await testarNoMotor(c, prov, m);
        // medição REAL entra no roteador: latência/disponibilidade e acerto da conta de teste
        const k = chaveMetrica(`motor:${prov}`, m);
        gravarEvento({ k, ok: t.estado === "ok", ms: t.ms ?? 0, ...(t.status !== undefined ? { status: t.status } : {}) });
        if (t.estado === "ok") gravarEvento({ k, ok: true, ms: 0, status: -1, qualidade: t.acertou ? 1 : 0 });
        out.push(t);
        setTestes([...out]);
      }
      if (!out.length) setMsg("Nenhum modelo local alcançável. Instale o Ollama (grátis) ou o OpenJarvis e baixe um modelo.");
    } catch (e) {
      setMsg((e as Error).message);
    }
    setOcupado(false);
  };

  const c = lerCredMotor();
  return (
    <article className={`cartao-conexao ${saude ? "ligado" : "desligado"}`}>
      <header>
        <h3>Motor local (OpenJarvis e DSPy)</h3>
        <span className="selo">{saude ? "Conectado" : "Desconectado"}</span>
      </header>
      <p>
        Roda no seu computador e fala com modelos locais gratuitos, com o OpenJarvis (Stanford, Apache-2.0) e o DSPy (Stanford, MIT). Baixe <a href="/motor/maximus_motor.py" download>maximus_motor.py</a>, rode <code>python maximus_motor.py</code> e cole o token que ele imprime.
      </p>
      {!c || !saude ? (
        <form
          className="linha-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (salvarCredMotor({ token: token.trim(), porta: PORTA_MOTOR })) {
              setToken("");
              void carregar();
            } else setMsg("Token fora do formato.");
          }}
        >
          <label htmlFor="token-motor">Token do motor</label>
          <input id="token-motor" type="password" autoComplete="off" value={token} onChange={(e) => setToken(e.target.value)} />
          <button type="submit" className="ask" disabled={!token.trim()}>Conectar</button>
        </form>
      ) : (
        <>
          <ul className="ledger">
            <li><strong>OpenJarvis</strong>: {saude.openjarvis.instalado ? `instalado ${saude.openjarvis.versao ?? ""} (${saude.openjarvis.licenca ?? "licença ?"})` : "não instalado"}</li>
            <li><strong>DSPy</strong>: {saude.dspy.instalado ? `instalado ${saude.dspy.versao ?? ""}` : "não instalado"}</li>
            {Object.entries(saude.provedores).map(([p, v]) => (
              <li key={p}><strong>{p}</strong>: {v.chave !== undefined ? (v.chave ? "chave presente no ambiente" : "sem chave") : v.alcancavel ? `${v.modelos?.length} modelo(s) local(is)` : "não alcançável"}</li>
            ))}
          </ul>
          {saude.provedores.ollama?.detalhes?.length ? (
            <ul className="ledger">
              {saude.provedores.ollama.detalhes.map((d) => <li key={d.nome}>Ollama · {d.nome}: {d.params}, {d.quant}, {d.gb} GB em disco</li>)}
            </ul>
          ) : null}
          <div className="linha-form">
            <label htmlFor="pref-motor">Preferir</label>
            <select id="pref-motor" value={pref} onChange={(e) => { const v = e.target.value === "nuvem" ? "nuvem" : "local"; setPref(v); salvarPreferencia(v); }}>
              <option value="local">modelos locais (Ollama/LM Studio) primeiro</option>
              <option value="nuvem">provedores com chave primeiro</option>
            </select>
          </div>
          <div className="linha-form">
            <button type="button" className="ask" disabled={ocupado} onClick={() => void testarTodos()}>{ocupado ? "Testando…" : "Testar modelos locais"}</button>
            <button type="button" className="ask" onClick={() => { esquecerMotor(); setSaude(null); setTestes([]); }}>Desconectar</button>
          </div>
          <ul className="ledger">
            {testes.map((t) => (
              <li key={`${t.prov}|${t.modelo}`}>{t.modelo}: {t.estado === "ok" ? `respondeu em ${((t.ms ?? 0) / 1000).toFixed(1)} s, ${t.acertou ? "acertou" : "errou"} a conta de teste` : `falhou (${t.motivo ?? t.status})`}</li>
            ))}
          </ul>
        </>
      )}
      <details>
        <summary>Como baixar modelos gratuitos no Ollama</summary>
        <ol>
          <li>Instale o Ollama (grátis, ollama.com) e deixe-o rodando.</li>
          <li>Escolha pelo tamanho da sua memória (RAM, ou VRAM se tiver placa de vídeo): 8 GB → <code>ollama pull llama3.2:3b</code>; 16 GB → <code>ollama pull gpt-oss:20b</code> (o modelo de 20 bilhões do projeto); mais que isso → modelos maiores da biblioteca do Ollama.</li>
          <li>Não use modelos marcados como “cloud”/remotos: não são locais e podem ter custo. O motor ignora esses.</li>
          <li>Rode o motor, cole o token acima e use “Testar modelos locais”. Um modelo só conta como funcionando depois que responde aqui.</li>
        </ol>
        <p>O comando <code>ollama launch claude</code> do Ollama abre o Claude Code usando um modelo seu: é outra coisa, serve para programar, não liga o MAXIMUS.</p>
      </details>
      {msg ? <p role="status">{msg}</p> : null}
    </article>
  );
}
