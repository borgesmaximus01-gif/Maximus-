import { describe, expect, it } from "vitest";
import { RedeNeural, type Amostra } from "@/lib/neural/mlp";
import { caracteristicas } from "@/lib/neural/texto";
import { Roteador } from "@/lib/neural/roteador";
import { MODE_IDS } from "@/lib/security";

describe("rede neural: a retropropagação calcula o gradiente certo", () => {
  it("confere cada derivada com diferenças finitas", () => {
    const rede = new RedeNeural([7, 5, 4, 3], 3);
    const lote: Amostra[] = [
      { x: { idx: [0, 3, 6], val: [0.5, -1, 0.8] }, y: 2 },
      { x: { idx: [1, 2], val: [1, 0.3] }, y: 0 },
      { x: { idx: [4, 5, 6], val: [0.2, 0.9, -0.4] }, y: 1 },
    ];
    const { gW, gb } = rede.gradientes(lote);
    const perda = () => rede.gradientes(lote).perda;
    const h = 1e-6;
    let maior = 0;
    let conferidos = 0;
    for (let l = 0; l < rede.camadas; l++) {
      for (let k = 0; k < rede.W[l].length; k += 3) {
        const orig = rede.W[l][k];
        rede.W[l][k] = orig + h;
        const p = perda();
        rede.W[l][k] = orig - h;
        const m = perda();
        rede.W[l][k] = orig;
        const num = (p - m) / (2 * h);
        maior = Math.max(maior, Math.abs(num - gW[l][k]) / Math.max(1e-6, Math.abs(num) + Math.abs(gW[l][k])));
        conferidos++;
      }
      for (let k = 0; k < rede.b[l].length; k++) {
        const orig = rede.b[l][k];
        rede.b[l][k] = orig + h;
        const p = perda();
        rede.b[l][k] = orig - h;
        const m = perda();
        rede.b[l][k] = orig;
        const num = (p - m) / (2 * h);
        maior = Math.max(maior, Math.abs(num - gb[l][k]) / Math.max(1e-6, Math.abs(num) + Math.abs(gb[l][k])));
        conferidos++;
      }
    }
    expect(conferidos).toBeGreaterThan(30);
    expect(maior).toBeLessThan(1e-4);
  });

  it("aprende XOR (algo que nenhuma regra linear resolve) e as probabilidades somam 1", () => {
    const rede = new RedeNeural([2, 8, 2], 5);
    const dados: Amostra[] = [
      { x: { idx: [0, 1], val: [0, 0] }, y: 0 },
      { x: { idx: [0, 1], val: [0, 1] }, y: 1 },
      { x: { idx: [0, 1], val: [1, 0] }, y: 1 },
      { x: { idx: [0, 1], val: [1, 1] }, y: 0 },
    ];
    let perda = 0;
    for (let e = 0; e < 600; e++) perda = rede.epoca(dados, 4, 0.05, e);
    expect(perda).toBeLessThan(0.05);
    expect(rede.acuracia(dados)).toBe(1);
    const p = rede.prever(dados[1].x);
    expect(p[0] + p[1]).toBeCloseTo(1, 10);
  });
});

describe("características de texto", () => {
  it("são esparsas, normalizadas e estáveis", () => {
    const a = caracteristicas("Monte um treino de hipertrofia");
    const b = caracteristicas("monte um TREINO de hipertrofia");
    expect(a).toEqual(b);
    expect(a.idx.length).toBeGreaterThan(5);
    expect(Math.hypot(...a.val)).toBeCloseTo(1, 6);
    expect(a.idx.every((i) => i >= 0 && i < 2048)).toBe(true);
  });
  it("texto vazio não quebra", () => {
    expect(caracteristicas("   ").idx).toEqual([]);
  });
});

/** Frases que NÃO estão no conjunto de treino. */
const TESTE: [string, (typeof MODE_IDS)[number]][] = [
  ["qual a melhor forma de fazer agachamento sem dor nas costas", "treino"],
  ["quero um programa de academia para ganhar músculos", "treino"],
  ["quantas calorias tem um prato de arroz com feijão", "nutricao"],
  ["monte um cardápio com bastante proteína", "nutricao"],
  ["perco o sono toda noite e acordo no meio da madrugada", "sono"],
  ["a que horas devo ir dormir para acordar descansado", "sono"],
  ["ando muito ansioso e com a cabeça a mil", "mente"],
  ["como acalmar a mente quando estou estressado", "mente"],
  ["quero investir meu dinheiro e sair das dívidas", "financas"],
  ["como fazer um orçamento para gastar menos", "financas"],
  ["vou ter uma entrevista de emprego, como me preparar", "carreira"],
  ["como conseguir uma promoção na empresa", "carreira"],
  ["qual o melhor jeito de memorizar para a prova", "estudos"],
  ["quero aprender espanhol com um método eficiente", "estudos"],
  ["divida meu projeto em etapas com prazos semanais", "planejador"],
  ["monte um cronograma até a data de entrega", "planejador"],
  ["como criar constância e manter um hábito diário", "habitos"],
  ["perdi minha sequência de dias, como retomar", "habitos"],
  ["me ajude a priorizar o que importa na minha vida", "jarvis"],
  ["estou perdido e sobrecarregado, o que faço primeiro", "jarvis"],
];

describe("roteador neural de assuntos", () => {
  it("treina na hora, bate na validação e acerta frases inéditas", async () => {
    const r = new Roteador();
    const eventos: number[] = [];
    await r.treinar(40, (p) => eventos.push(p.perda));
    expect(eventos.length).toBe(40);
    expect(eventos[39]).toBeLessThan(eventos[0] * 0.5); // a perda realmente cai
    expect(r.rede.acuracia(r.validacao)).toBeGreaterThan(0.65);
    let ok = 0;
    for (const [t, modo] of TESTE) if (r.rotear(t).modo === modo) ok++;
    expect(ok / TESTE.length).toBeGreaterThanOrEqual(0.8);
  }, 60_000);

  it("explica a decisão e aprende com a correção do usuário", async () => {
    const r = new Roteador();
    await r.treinar(40);
    const frase = "treino de pernas e agachamento pesado";
    const exp = r.explicar(frase);
    expect(exp[0].peso).toBeGreaterThan(0);
    const top = r.rotear(frase);
    expect(top.p.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 8);
    const estranha = "kombucha artesanal fermentada em casa";
    const { antes, depois } = await r.aprender(estranha, "nutricao");
    expect(depois.p[MODE_IDS.indexOf("nutricao")]).toBeGreaterThan(antes.p[MODE_IDS.indexOf("nutricao")]);
    expect(depois.modo).toBe("nutricao");
    expect(r.extras).toHaveLength(1);
  }, 60_000);
});
