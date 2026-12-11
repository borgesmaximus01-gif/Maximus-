/**
 * Faísca ao clicar: alguns pontos de luz saem do botão e somem (meio segundo).
 * Só CSSOM (el.style), compatível com a CSP sem estilo inline. Respeita "reduzir movimento".
 */
export function faiscar(el: HTMLElement, n = 10) {
  if (typeof window === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i");
    s.className = "faisca";
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const d = 22 + Math.random() * 16;
    s.style.setProperty("--dx", `${Math.cos(a) * d}px`);
    s.style.setProperty("--dy", `${Math.sin(a) * d}px`);
    s.style.setProperty("--t", `${380 + Math.random() * 220}ms`);
    s.addEventListener("animationend", () => s.remove(), { once: true });
    el.appendChild(s);
  }
  el.classList.remove("pulso");
  void el.offsetWidth;
  el.classList.add("pulso");
}

/** Liga a faísca em qualquer botão redondo da página (delegação: um único ouvinte). */
export function ligarFaiscas(): () => void {
  const h = (e: PointerEvent) => {
    const b = (e.target as HTMLElement | null)?.closest?.<HTMLElement>(".icon, .send.seta, .redondo");
    if (b && !(b as HTMLButtonElement).disabled) faiscar(b);
  };
  document.addEventListener("pointerdown", h);
  return () => document.removeEventListener("pointerdown", h);
}
