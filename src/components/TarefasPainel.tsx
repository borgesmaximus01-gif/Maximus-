"use client";

import { useCallback, useEffect, useState } from "react";
import { aprovarPassoTarefa, cancelarTarefa, criarTarefa, lerCredMotor, listarTarefas, type TarefaMotor } from "@/lib/motorLocal";

/** Tarefas persistentes do motor: continuam com o site fechado (enquanto o motor roda), guardam checkpoint em disco e retomam depois de reinício. */
export default function TarefasPainel() {
  const [tarefas, setTarefas] = useState<TarefaMotor[] | null>(null);
  const [trab, setTrab] = useState(false);
  const [msg, setMsg] = useState("");
  const [objetivo, setObjetivo] = useState("");
  const [passos, setPassos] = useState("");
  const [aprova, setAprova] = useState(true);

  const atualizar = useCallback(async () => {
    const c = lerCredMotor();
    if (!c) return setTarefas(null);
    try {
      const r = await listarTarefas(c);
      setTarefas(r.tarefas);
      setTrab(r.trabalhador);
    } catch {
      setTarefas(null);
    }
  }, []);
  useEffect(() => {
    void atualizar();
    const t = setInterval(() => void atualizar(), 4000);
    return () => clearInterval(t);
  }, [atualizar]);

  const agir = async (f: (c: NonNullable<ReturnType<typeof lerCredMotor>>) => Promise<unknown>) => {
    const c = lerCredMotor();
    if (!c) return;
    setMsg("");
    try { await f(c); } catch (e) { setMsg((e as Error).message); }
    void atualizar();
  };

  return (
    <article className="card" aria-label="Tarefas persistentes">
      <h3>Tarefas persistentes</h3>
      {tarefas === null ? (
        <p className="note">Motor local não pareado ou desligado: sem tarefas persistentes. Pareie em Conexões &gt; Motor local.</p>
      ) : (
        <>
          <p className="lead">{trab ? "Trabalhador em segundo plano ligado: as tarefas seguem com o site fechado enquanto o motor rodar." : 'Trabalhador desligado: para rodar sozinhas, escreva "tarefas": {"ligado": true} no arquivo do motor e reinicie.'}</p>
          <form className="add" onSubmit={(e) => { e.preventDefault(); const ps = passos.split("\n").map((x) => x.trim()).filter(Boolean); if (objetivo.trim() && ps.length) void agir((c) => criarTarefa(c, objetivo.trim(), ps, aprova)).then(() => { setObjetivo(""); setPassos(""); }); }}>
            <input aria-label="Objetivo da tarefa" value={objetivo} onChange={(e) => setObjetivo(e.target.value)} maxLength={300} placeholder="Objetivo" />
            <textarea aria-label="Passos (um por linha)" rows={3} value={passos} onChange={(e) => setPassos(e.target.value)} placeholder={"Um passo por linha; cada um recebe o resultado do anterior"} />
            <label><input type="checkbox" checked={aprova} onChange={(e) => setAprova(e.target.checked)} /> pedir minha aprovação antes do último passo</label>
            <button type="submit">Criar tarefa</button>
          </form>
          {msg && <p className="note erro" role="alert">{msg}</p>}
          {tarefas.length === 0 && <p className="note">Nenhuma tarefa.</p>}
          {tarefas.map((t) => (
            <div key={t.id} role="group" aria-label={`Tarefa ${t.objetivo}`}>
              <p><strong>{t.objetivo}</strong> — {t.estado.replace("_", " ")} <small>(checkpoint {new Date(t.checkpoint * 1000).toLocaleTimeString("pt-BR")})</small></p>
              <ol>
                {t.passos.map((p) => (
                  <li key={p.id}>
                    {p.tipo} {p.id}: {p.estado}{p.saida ? ` — ${p.saida.slice(0, 160)}` : ""}
                    {p.estado === "aguardando" && <button type="button" onClick={() => void agir((c) => aprovarPassoTarefa(c, t.id, p.id))}>Aprovar</button>}
                  </li>
                ))}
              </ol>
              {!["concluida", "cancelada", "falhou"].includes(t.estado) && <button type="button" onClick={() => void agir((c) => cancelarTarefa(c, t.id))}>Cancelar</button>}
            </div>
          ))}
        </>
      )}
    </article>
  );
}
