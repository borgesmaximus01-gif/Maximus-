import { createElement, type ReactNode } from "react";
import FormulaKatex from "./FormulaKatex";
import { blocos, latexParaMath, TAGS_MATH, trechos, type MNode } from "@/lib/mdx";
import Codigo from "./Codigo";

/*
 * Renderizador seguro: só gera elementos React (nada de HTML cru).
 * Suporta **negrito**, _itálico_, `código`, listas, blocos de código com realce, e fórmulas LaTeX simples
 * ($...$, $$...$$, \(...\), \[...\]) desenhadas em MathML a partir de uma lista fixa de elementos.
 */

function desenhaNo(n: MNode, k: number): ReactNode {
  if (!TAGS_MATH.has(n.n)) return null; // cinto e suspensório: o parser já só produz elementos permitidos
  if ("t" in n) return createElement(n.n, { key: k }, n.t);
  return createElement(n.n, { key: k }, ...n.c.map(desenhaNo));
}

function Formula({ tex, destaque }: { tex: string; destaque: boolean }) {
  const arvore = latexParaMath(tex);
  if (!arvore || !("c" in arvore)) return <FormulaKatex tex={tex} destaque={destaque} />;
  const el = createElement("math", { display: destaque ? "block" : "inline", alttext: tex }, ...arvore.c.map(desenhaNo));
  return destaque ? <div className="tex-bloco">{el}</div> : <span className="tex">{el}</span>;
}

function inline(text: string): ReactNode[] {
  return trechos(text).map((t, k) => {
    switch (t.k) {
      case "b":
        return <strong key={k}>{t.s}</strong>;
      case "i":
        return <em key={k}>{t.s}</em>;
      case "code":
        return (
          <code key={k} className="cod">
            {t.s}
          </code>
        );
      case "m":
        return <Formula key={k} tex={t.s} destaque={false} />;
      default:
        return t.s;
    }
  });
}

export default function Markdown({ text }: { text: string }) {
  return (
    <>
      {blocos(text).map((b, i) => {
        switch (b.k) {
          case "code":
            return <Codigo key={i} lang={b.lang} code={b.code} />;
          case "math":
            return <Formula key={i} tex={b.tex} destaque />;
          case "ul":
            return (
              <ul key={i}>
                {b.itens.map((it, j) => (
                  <li key={j}>{inline(it)}</li>
                ))}
              </ul>
            );
          default:
            return <p key={i}>{inline(b.t)}</p>;
        }
      })}
    </>
  );
}
