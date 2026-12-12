"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { EVENTO_REFLEXAO, deveRefletir, guardarReflexao, lerAjuste, lerReflexoes, refletir, salvarAjuste, type Reflexao } from "@/lib/reflexao";
import type { State } from "@/lib/store";

const agoraMin = () => new Date().getHours() * 60 + new Date().getMinutes();

/**
 * Pensar sozinho: enquanto o MAXIMUS está aberto e há uma IA ligada, ele olha a sua agenda e metas de tempos em tempos
 * (no máximo a cada 3 horas, entre 7h e 22h) e guarda uma reflexão. `aoPensar` avisa a tela (aviso e, se a voz estiver ligada, fala).
 */
export function usePensarSozinho(state: State, hojeIso: string, aoPensar: (r: Reflexao) => void) {
  const est = useRef(state);
  est.current = state;
  const dia = useRef(hojeIso);
  dia.current = hojeIso;
  const cb = useRef(aoPensar);
  cb.current = aoPensar;
  const ocupado = useRef(false);
  useEffect(() => {
    const tentar = async () => {
      if (ocupado.current || document.hidden) return;
      const { temIA } = await import("@/lib/conselho");
      if (!deveRefletir(new Date(), lerAjuste(), temIA())) return;
      ocupado.current = true;
      // marca antes: se a IA falhar, não insiste a cada tique (tenta de novo só no próximo intervalo)
      salvarAjuste({ ultima: Date.now() });
      try {
        const r = await refletir(est.current, dia.current, agoraMin());
        guardarReflexao(r);
        cb.current(r);
      } catch {
        /* sem IA ou fora do ar: tenta no próximo intervalo */
      } finally {
        ocupado.current = false;
      }
    };
    const primeiro = setTimeout(() => void tentar(), 25_000);
    const ciclo = setInterval(() => void tentar(), 10 * 60 * 1000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(ciclo);
    };
  }, []);
}

const quando = (t: number) => new Date(t).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default function CartaoReflexao({ state, hojeIso, onToast }: { state: State; hojeIso: string; onToast: (m: string) => void }) {
  const [lista, setLista] = useState<Reflexao[]>([]);
  const [ligado, setLigado] = useState(true);
  const [pensando, setPensando] = useState(false);
  const [erro, setErro] = useState("");
  const recarregar = useCallback(() => setLista(lerReflexoes()), []);
  useEffect(() => {
    recarregar();
    setLigado(lerAjuste().ligado);
    window.addEventListener(EVENTO_REFLEXAO, recarregar);
    return () => window.removeEventListener(EVENTO_REFLEXAO, recarregar);
  }, [recarregar]);
  const r = lista[0];
  const agora = async () => {
    setErro("");
    setPensando(true);
    try {
      const n = await refletir(state, hojeIso, agoraMin());
      guardarReflexao(n);
      salvarAjuste({ ultima: Date.now() });
      onToast("Pensei em algo para você.");
    } catch (e) {
      setErro((e as Error).message || "Não consegui pensar agora.");
    }
    setPensando(false);
  };
  return (
    <section className="reflexao" aria-label="O que o MAXIMUS pensou por conta própria">
      <header>
        <h3 className="sec first">Pensando por conta própria</h3>
        <label className="marca">
          <input
            type="checkbox"
            checked={ligado}
            onChange={(e) => {
              setLigado(e.target.checked);
              salvarAjuste({ ligado: e.target.checked });
            }}
          />{" "}
          Pensar sozinho (a cada 3 h, com o site aberto)
        </label>
      </header>
      {r ? (
        <div>
          <p className="big-read">{r.observacao}</p>
          <ul className="sugestoes">
            {r.sugestoes.map((s) => (
              <li key={s.texto}>
                <b>{s.texto}</b>
                {s.porque && <small> {s.porque}</small>}
              </li>
            ))}
          </ul>
          {r.pergunta && <p className="note">{r.pergunta}</p>}
          <small className="dim">{quando(r.quando)}</small>
        </div>
      ) : (
        <p className="note">Ainda não pensei em nada. Com uma IA ligada, olho a sua agenda e metas de tempos em tempos e deixo uma observação aqui. Só funciona com o site aberto: não há nada rodando em segundo plano.</p>
      )}
      <div className="row">
        <button className="ghost" onClick={agora} disabled={pensando}>
          {pensando ? "Pensando…" : "Pensar agora"}
        </button>
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </section>
  );
}
