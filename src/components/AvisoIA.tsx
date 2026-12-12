"use client";

import { useEffect, useState } from "react";
import { comIaAberta, lerConselho, salvarConselho, temIA } from "@/lib/conselho";
import { lerLocal } from "@/lib/llmlocal";

/**
 * Sem nenhuma IA ligada, o MAXIMUS só tem o cérebro de regras (contas, planos, modelos prontos) e não responde "qualquer coisa".
 * Este aviso aparece só nesse caso e oferece o caminho mais curto: ligar a IA aberta (sem chave) ou colar uma chave.
 */
export default function AvisoIA({ onConexoes, onToast }: { onConexoes: () => void; onToast: (m: string) => void }) {
  const [falta, setFalta] = useState(false);
  useEffect(() => setFalta(!temIA() && !lerLocal()), []);
  if (!falta) return null;
  return (
    <aside className="aviso-ia" role="note" aria-label="Ligar uma IA">
      <p>
        <b>Falta ligar uma IA.</b> Sem ela eu só resolvo contas e monto planos prontos; para pensar em qualquer assunto eu preciso de um modelo de linguagem.
      </p>
      <div className="row">
        <button
          type="button"
          className="ask"
          onClick={() => {
            if (salvarConselho(comIaAberta(lerConselho()))) {
              setFalta(false);
              onToast("IA aberta ligada. Pode perguntar qualquer coisa.");
            }
          }}
        >
          Ligar a IA aberta (sem chave)
        </button>
        <button type="button" className="ask fraco" onClick={onConexoes}>
          Colar chave NVIDIA, OpenRouter, Groq ou Gemini
        </button>
      </div>
    </aside>
  );
}
