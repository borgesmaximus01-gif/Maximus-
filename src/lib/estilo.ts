/**
 * Aplica estilos pelo CSSOM (element.style.setProperty), que a CSP permite, em vez de atributos style="" no HTML,
 * que `style-src-attr` bloqueia. Uso: <i ref={estilo({ width: "40%", "--p": 0.5 })} />
 * Os nomes são propriedades CSS em kebab-case ou variáveis (--x); os valores são sempre texto/número do próprio app.
 */
export const estilo =
  (props: Record<string, string | number>) =>
  (el: HTMLElement | null) => {
    if (!el) return;
    for (const [k, v] of Object.entries(props)) el.style.setProperty(k, String(v));
  };
