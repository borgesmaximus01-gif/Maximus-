import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChamadaFerramenta } from "@/components/ChamadaFerramenta";

describe("ChamadaFerramenta (affectUI, MIT)", () => {
  it("mostra nome, resumo e estado de sucesso", () => {
    const html = renderToStaticMarkup(
      createElement(ChamadaFerramenta, { name: "calcular", summary: "2 + 2", status: "success", duration: 120, args: { expr: "2+2" }, result: 4 }),
    );
    expect(html).toContain("calcular");
    expect(html).toContain("2 + 2");
    expect(html).toContain('data-theme="dark"');
  });
  it("mostra a mensagem de erro quando a ferramenta falha", () => {
    const html = renderToStaticMarkup(
      createElement(ChamadaFerramenta, { name: "ler_pagina", status: "error", error: "tempo esgotado", defaultOpen: true }),
    );
    expect(html).toContain("tempo esgotado");
  });
});
