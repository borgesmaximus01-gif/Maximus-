"use client";

import { useCallback, useEffect, useState } from "react";
import { cancelarNos, lerCredMotor, listarNos, rotearNos, type NoRemoto, type RespostaNo } from "@/lib/motorLocal";

/** Nós externos: modelos grandes rodam em máquinas de outros (camadas gratuitas); chaves ficam só no PC, nunca neste navegador. */
export default function NosPainel() {
  const [nos, setNos] = useState<NoRemoto[] | null>(null);
  const [pergunta, setPergunta] = useState("");
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [res, setRes] = useState<RespostaNo | null>(null);
  const [erro, setErro] = useState("");

  const atualizar = useCallback(async () => {
    const c = lerCredMotor();
    if (!c) return setNos(null);
    try { setNos(await listarNos(c)); } catch { setNos(null); }
  }, []);
  useEffect(() => {
    void atualizar();
    const t = setInterval(() => void atualizar(), 5000);
    return () => clearInterval(t);
  }, [atualizar]);

  const enviar = async () => {
    const c = lerCredMotor();
    if (!c || !nos || !pergunta.trim()) return;
    const prefs = nos.filter((n) => n.chave !== false).map((n) => ({ no: n.id, modelo: n.modelos[0] }));
    if (!prefs.length) return setErro("Nenhum nó tem chave configurada no PC. No PC, rode: python motor\\maximus_motor.py --guardar-chave groq (ou gemini, nvidia, openrouter) e reinicie o motor.");
    const id = crypto.randomUUID();
    setOcupado(id); setErro(""); setRes(null);
    try { setRes(await rotearNos(c, prefs, [{ role: "user", content: pergunta.trim() }], id)); } catch (e) { setErro((e as Error).message); }
    setOcupado(null);
  };

  return (
    <article className="card" aria-label="Nós externos">
      <h3>Nós externos (modelos grandes)</h3>
      {nos === null ? (
        <p className="note">Motor local não pareado: sem nós externos. Pareie em Conexões &gt; Motor local.</p>
      ) : (
        <>
          <p className="lead">As chaves ficam só no PC (arquivo local do motor, permissão só do seu usuário). Aqui só aparece se existe chave, nunca o valor. Custo: R$ 0, dentro das cotas gratuitas de cada provedor.</p>
          <ul>
            {nos.map((n) => (
              <li key={n.id}><strong>{n.id}</strong> ({n.tipo}, {n.host}) — {n.chave === null ? "sem chave necessária" : n.chave ? "chave presente" : `sem chave (defina ${n.variavel})`}<br /><small>{n.cota || "sem cota documentada"}</small></li>
            ))}
          </ul>
          <form className="add" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
            <input aria-label="Pergunta ao modelo grande" value={pergunta} onChange={(e) => setPergunta(e.target.value)} maxLength={2000} placeholder="Pergunta para um modelo grande" />
            <button type="submit" disabled={!!ocupado}>Perguntar</button>
            {ocupado && <button type="button" onClick={() => { const c = lerCredMotor(); if (c) void cancelarNos(c, ocupado); }}>Cancelar</button>}
          </form>
          {erro && <p className="note erro" role="alert">{erro}</p>}
          {res && (
            <div role="status" aria-label="Resposta do nó">
              <p><small>Respondeu: {res.no} / {res.modelo} em {res.ms} ms{res.fallback ? " (houve fallback)" : ""}</small></p>
              {res.tentativas?.map((t) => <p key={t.no} className="note">Falhou antes: {t.no} ({t.status}) {t.motivo}</p>)}
              <pre>{res.texto}</pre>
            </div>
          )}
        </>
      )}
    </article>
  );
}
