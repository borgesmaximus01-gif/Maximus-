import katex from "katex";
import { describe, expect, it } from "vitest";

describe("KaTeX como reserva", () => {
  it("renderiza matriz e recusa href com trust desligado", () => {
    const h = katex.renderToString(String.raw`\begin{pmatrix}a&b\\c&d\end{pmatrix}`, { displayMode: true, throwOnError: true, trust: false });
    expect(h).toContain("katex");
    const h2 = katex.renderToString(String.raw`\href{javascript:alert(1)}{x}`, { throwOnError: false, trust: false });
    expect(h2).not.toContain("href=");
    expect(h2).not.toContain("<a ");
    expect(katex.renderToString(String.raw`\href{https://x.y}{x}`, { throwOnError: false, trust: false })).not.toContain("<a ");
  });
});
