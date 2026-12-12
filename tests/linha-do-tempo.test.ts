import { describe, expect, it } from "vitest";
import { CURSOS } from "@/lib/aula";
import { LOUSA_VAZIA, duracaoDe, estadoEm, linhaDoPasso, validarLinha, type LinhaDoTempo } from "@/lib/aula/linhaDoTempo";

const ev = (t: number, cmd: LinhaDoTempo[number]["cmd"]) => ({ t, cmd });
const exemplo: LinhaDoTempo = [
  ev(0, { c: "modelo3d", id: "molecula" }),
  ev(0, { c: "narrar", texto: "Vamos ver a derivada.", ms: 2000 }),
  ev(1000, { c: "quadro", texto: "Limite do quociente" }),
  ev(1500, { c: "formula", latex: "f'(x)=\\lim_{h\\to0}\\frac{f(x+h)-f(x)}{h}" }),
  ev(2000, { c: "narrar", texto: "Veja a parábola.", ms: 1500 }),
  ev(2500, { c: "grafico", grafico: { curvas: [{ expr: "x^2" }], x: [-3, 3] } }),
  ev(3000, { c: "camera", vista: "topo", zoom: 2 }),
];

describe("linha do tempo da lousa", () => {
  it("aceita comandos válidos e recusa os inválidos", () => {
    expect(validarLinha(exemplo).ok).toBe(true);
    expect(validarLinha([ev(0, { c: "quadro", texto: "" })]).ok).toBe(false);
    expect(validarLinha([{ t: 0, cmd: { c: "executar", codigo: "alert(1)" } }]).ok).toBe(false);
    expect(validarLinha([{ t: 0, cmd: { c: "quadro", texto: "x", extra: 1 } }]).ok).toBe(false);
    expect(validarLinha([ev(5, { c: "limpar" }), ev(1, { c: "limpar" })])).toEqual({ ok: false, erro: "evento 1 fora de ordem" });
    expect(validarLinha(new Array(501).fill(ev(0, { c: "limpar" }))).ok).toBe(false);
    expect(validarLinha([ev(0, { c: "modelo3d", id: "../x" })]).ok).toBe(false);
  });
  it("recusa gráfico com expressão perigosa ou sem sentido (mesmo analisador sem eval)", () => {
    const g = (expr: string) => validarLinha([ev(0, { c: "grafico", grafico: { curvas: [{ expr }], x: [-1, 1] } })]).ok;
    expect(g("x^2")).toBe(true);
    expect(g("constructor")).toBe(false);
    expect(g("process.exit()")).toBe(false);
  });
  it("reconstrói o estado em qualquer instante, na ordem e fora dela (avançar, voltar, pular)", () => {
    expect(estadoEm(exemplo, -1)).toEqual(LOUSA_VAZIA);
    const a = estadoEm(exemplo, 1200);
    expect(a.narracao).toBe("Vamos ver a derivada.");
    expect(a.linhas).toEqual([{ texto: "Limite do quociente", formula: false }]);
    expect(a.modelo3d).toBe("molecula");
    expect(a.grafico).toBeNull();
    const fim = estadoEm(exemplo, 10_000);
    expect(fim.linhas).toHaveLength(2);
    expect(fim.linhas[1].formula).toBe(true);
    expect(fim.narracao).toBe("Veja a parábola.");
    expect(fim.grafico?.curvas[0].expr).toBe("x^2");
    expect(fim.camera).toEqual({ vista: "topo", zoom: 2 });
    // voltar: o mesmo instante dá o mesmo estado, e o estado antigo não vaza
    expect(estadoEm(exemplo, 1200)).toEqual(a);
    expect(estadoEm(exemplo, 0).linhas).toHaveLength(0);
  });
  it("limpar zera o quadro mas mantém a câmera", () => {
    const l: LinhaDoTempo = [...exemplo, ev(4000, { c: "limpar" })];
    const s = estadoEm(l, 4000);
    expect(s.linhas).toEqual([]);
    expect(s.grafico).toBeNull();
    expect(s.modelo3d).toBeNull();
    expect(s.camera.vista).toBe("topo");
  });
  it("a duração conta o fim da última fala", () => {
    expect(duracaoDe(exemplo)).toBe(3500);
  });
  it("todo passo de todo curso vira uma linha válida, com todos os pontos do quadro e o gráfico", () => {
    let passos = 0;
    for (const c of CURSOS)
      for (const p of c.passos) {
        passos++;
        const l = linhaDoPasso(p);
        const v = validarLinha(l);
        expect(v.ok, `${c.id}/${p.titulo}: ${"erro" in v ? v.erro : ""}`).toBe(true);
        const fim = estadoEm(l, duracaoDe(l));
        expect(fim.linhas).toHaveLength(p.quadro.length);
        expect(Boolean(fim.grafico)).toBe(Boolean(p.grafico));
        // pontos entram em ordem crescente: o estado nunca perde linhas ao avançar
        let n = 0;
        for (let t = 0; t <= duracaoDe(l); t += 700) {
          const k = estadoEm(l, t).linhas.length;
          expect(k).toBeGreaterThanOrEqual(n);
          n = k;
        }
      }
    expect(passos).toBeGreaterThan(10);
  });
});
