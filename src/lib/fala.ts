/** Tira Markdown e corta em fim de frase: o que se lê em voz alta precisa soar como fala. */
export function paraFala(md: string, max = 650): string {
  const t = md
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]/g, " uma fórmula. ")
    .replace(/\\\(([^\n]*?)\\\)|(?<![\\\w$])\$(?![\s$])([^$\n]+?)(?<![\s\\])\$(?!\d)/g, (_m, a?: string, b?: string) => (a ?? b ?? "").replace(/\\[A-Za-z]+|[{}^_\\]/g, " "))
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_#`>|~]/g, " ")
    .replace(/^\s*[-•]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const fim = Math.max(corte.lastIndexOf(". "), corte.lastIndexOf("? "), corte.lastIndexOf("! "));
  return (fim > 200 ? corte.slice(0, fim + 1) : corte).trim();
}
