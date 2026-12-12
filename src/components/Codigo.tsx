"use client";

import { useState } from "react";
import { realcar } from "@/lib/mdx";

/** Bloco de código com realce de sintaxe e botão de copiar. Só elementos React: o código nunca vira HTML. */
export default function Codigo({ lang, code }: { lang: string; code: string }) {
  const [copiado, setCopiado] = useState(false);
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 1800);
    } catch {
      /* sem permissão da área de transferência: o usuário ainda pode selecionar o texto */
    }
  };
  return (
    <figure className="codigo">
      <figcaption>
        <span>{lang || "código"}</span>
        <button type="button" onClick={copiar} aria-label={copiado ? "Código copiado" : `Copiar o código${lang ? ` em ${lang}` : ""}`}>
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </figcaption>
      <pre tabIndex={0}>
        <code>
          {realcar(code, lang).map((t, i) =>
            t.t === "txt" ? (
              t.s
            ) : (
              <span key={i} className={`tk-${t.t}`}>
                {t.s}
              </span>
            ),
          )}
        </code>
      </pre>
    </figure>
  );
}
