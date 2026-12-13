"use client";
import { useEffect, useState } from "react";
import { EVENTO_EMERGENCIA, acionarEmergencia, lerEmergencia, liberarEmergencia } from "@/lib/emergencia";
import { mudarConexoes } from "@/lib/conexoes";

/** Botão de emergência (§62): dois toques para acionar; depois mostra a trava e o botão de liberar. Nada é feito sem o segundo toque. */
export function BotaoEmergencia() {
  const [ativa, setAtiva] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    const ler = () => setAtiva(lerEmergencia().ativa);
    ler();
    window.addEventListener(EVENTO_EMERGENCIA, ler);
    window.addEventListener("storage", ler);
    return () => {
      window.removeEventListener(EVENTO_EMERGENCIA, ler);
      window.removeEventListener("storage", ler);
    };
  }, []);

  if (ativa) {
    return (
      <div className="emerg-faixa" role="status">
        <b>Emergência: agentes travados, conexões apagadas</b>
        <button type="button" className="gfx" onClick={() => { liberarEmergencia(); setAviso(""); }}>Liberar</button>
      </div>
    );
  }
  if (!confirmando) {
    return (
      <button type="button" className="gfx emerg" onClick={() => setConfirmando(true)} aria-label="Emergência" title="Trava os agentes, apaga as conexões deste aparelho e encerra a sessão">
        <span aria-hidden="true">!</span>
        <span className="emerg-txt">Emergência</span>
      </button>
    );
  }
  return (
    <div className="emerg-caixa" role="alertdialog" aria-label="Confirmar emergência">
      <p>Travar os agentes, apagar as conexões deste aparelho e encerrar a sessão?</p>
      <button
        type="button"
        className="gfx"
        onClick={async () => {
          const r = await acionarEmergencia({ limparConexoes: () => mudarConexoes((c) => ({ cofre: c.cofre })), encerrarSessao: () => fetch("/api/acesso", { method: "DELETE", credentials: "same-origin" }) });
          setConfirmando(false);
          setAviso(r.sessaoEncerrada ? "" : "Sessão não encerrada (sem rede ou portão desligado).");
        }}
      >
        Confirmar
      </button>
      <button type="button" className="gfx" onClick={() => setConfirmando(false)}>Cancelar</button>
      {aviso ? <small>{aviso}</small> : null}
    </div>
  );
}
