"use client";

import { useEffect, useState } from "react";
import { lerCredMotor, PORTA_MOTOR, salvarCredMotor, esquecerMotor, saudeMotor, testarNoMotor, type SaudeMotor, type TesteMotor } from "@/lib/motorLocal";

/** Motor local: modelos no seu computador (Ollama, LM Studio, OpenJarvis) e DSPy. Mostra só o que o motor confirma. */
export default function MotorLocal() {
  const [token, setToken] = useState("");
  const [saude, setSaude] = useState<SaudeMotor | null>(null);
  const [testes, setTestes] = useState<TesteMotor[]>([]);
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const carregar = async () => {
    const c = lerCredMotor();
    if (!c) return;
    try {
      setSaude(await saudeMotor(c));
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
      for (const [prov, v] of Object.entries(saude.provedores)) for (const m of (v.modelos ?? []).slice(0, 3)) out.push(await testarNoMotor(c, prov, m)), setTestes([...out]);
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
      {msg ? <p role="status">{msg}</p> : null}
    </article>
  );
}
