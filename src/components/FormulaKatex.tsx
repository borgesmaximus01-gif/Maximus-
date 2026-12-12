"use client";

import { useEffect, useState } from "react";

/**
 * Reserva para fórmulas que o renderizador MathML interno não cobre (matrizes, alinhamentos, etc.).
 * KaTeX é carregado só quando precisa; trust desligado (sem \href, \includegraphics) e erro vira o texto original.
 */
export default function FormulaKatex({ tex, destaque }: { tex: string; destaque: boolean }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    void (async () => {
      try {
        const [{ default: katex }] = await Promise.all([import("katex"), import("katex/dist/katex.min.css")]);
        const h = katex.renderToString(tex, { displayMode: destaque, throwOnError: true, trust: false, strict: "ignore", maxSize: 20, maxExpand: 500 });
        if (vivo) setHtml(h);
      } catch {
        if (vivo) setHtml(null);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [tex, destaque]);
  if (!html) return <code className="tex-erro">{destaque ? `$$${tex}$$` : `$${tex}$`}</code>;
  return destaque ? <div className="tex-bloco" dangerouslySetInnerHTML={{ __html: html }} /> : <span className="tex" dangerouslySetInnerHTML={{ __html: html }} />;
}
