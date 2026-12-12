import { beforeEach, describe, expect, it, vi } from "vitest";
import { _reiniciar, falarNeural, VOZ_NEURAL_POR_LINGUA, type Deps } from "../src/lib/voz/neural";
import { PREFS_PADRAO } from "../src/lib/vozes";

const F = (n: string) => `${n} ${"palavra ".repeat(16).trim()}.`; // ~130 caracteres: cada uma vira uma frase própria
const wav = () => new Blob(["RIFF"]);
function deps(o: Partial<Deps> = {}) {
  const reserva = vi.fn((_t: string, _p: unknown, fim: () => void) => (fim(), { parar() {} }));
  const tocadas: Blob[] = [];
  const d: Deps = {
    ligada: () => true,
    carregarMotor: async () => ({ predict: async () => wav() }),
    tocar: (a) => (tocadas.push(a), { comecou: Promise.resolve(), fim: Promise.resolve(), parar() {} }),
    reserva: reserva as unknown as Deps["reserva"],
    ...o,
  };
  return { d, reserva, tocadas };
}
const falar = (t: string, d: Deps, aoComecar?: () => void) => new Promise<void>((res) => falarNeural(t, PREFS_PADRAO, res, aoComecar, d));

describe("voz neural aberta com queda para a voz do aparelho (motor simulado)", () => {
  beforeEach(() => _reiniciar());

  it("desligada: fala direto pela voz do aparelho, sem tocar o motor", async () => {
    const carregar = vi.fn();
    const { d, reserva } = deps({ ligada: () => false, carregarMotor: carregar });
    await falar("Olá. Tudo bem?", d);
    expect(reserva).toHaveBeenCalledOnce();
    expect(carregar).not.toHaveBeenCalled();
  });

  it("ligada: sintetiza frase por frase na voz da língua e não usa a reserva", async () => {
    const pedidos: { text: string; voiceId: string }[] = [];
    const { d, reserva, tocadas } = deps({ carregarMotor: async () => ({ predict: async (c) => (pedidos.push(c), wav()) }) });
    const comecou = vi.fn();
    await falar(`${F("A")} ${F("B")}`, d, comecou);
    await Promise.resolve();
    expect(pedidos.map((p) => p.voiceId)).toEqual([VOZ_NEURAL_POR_LINGUA["pt-BR"], VOZ_NEURAL_POR_LINGUA["pt-BR"]]);
    expect(tocadas.length).toBe(2);
    expect(reserva).not.toHaveBeenCalled();
    expect(comecou).toHaveBeenCalledTimes(1);
  });

  it("falha ao carregar o motor: cai na reserva com o texto inteiro e não tenta de novo na sessão", async () => {
    const { d, reserva } = deps({ carregarMotor: async () => { throw new Error("CSP"); } });
    await falar(`${F("A")} ${F("B")}`, d);
    expect(reserva).toHaveBeenCalledOnce();
    expect(reserva.mock.calls[0][0]).toBe(`${F("A")} ${F("B")}`);
    await falar("De novo.", d);
    expect(reserva).toHaveBeenCalledTimes(2);
  });

  it("falha no meio: o RESTANTE sai na reserva", async () => {
    let n = 0;
    const { d, reserva } = deps({ carregarMotor: async () => ({ predict: async () => { if (++n === 2) throw new Error("onnx"); return wav(); } }) });
    await falar(`${F("A")} ${F("B")} ${F("C")}`, d);
    expect(reserva).toHaveBeenCalledOnce();
    expect(reserva.mock.calls[0][0]).toBe(`${F("B")} ${F("C")}`);
  });

  it("parar() interrompe sem chamar a reserva e sem chamar fim", async () => {
    const fim = vi.fn();
    let solta!: () => void;
    const { d, reserva } = deps({ tocar: () => ({ comecou: Promise.resolve(), fim: new Promise<void>((r) => (solta = r)), parar: () => solta() }) });
    const h = falarNeural(`${F("A")} ${F("B")}`, PREFS_PADRAO, fim, undefined, d);
    await new Promise((r) => setTimeout(r, 10));
    h.parar();
    await new Promise((r) => setTimeout(r, 10));
    expect(fim).not.toHaveBeenCalled();
    expect(reserva).not.toHaveBeenCalled();
  });

  it("texto vazio não quebra", async () => {
    const { d, reserva } = deps();
    await falar("   ", d);
    expect(reserva).toHaveBeenCalledOnce();
  });
});

import { urlLocal } from "../src/lib/voz/neural";
describe("endereços da voz neural servidos pelo próprio site", () => {
  it("reescreve só os dois CDNs da biblioteca para /voz", () => {
    expect(urlLocal("https://cdnjs.cloudflare.com/ajax/libs/onnxruntime-web/1.18.0/ort-wasm-simd-threaded.wasm")).toBe("/voz/ort/ort-wasm-simd-threaded.wasm");
    expect(urlLocal("https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm")).toBe("/voz/piper_phonemize.wasm");
    expect(urlLocal("https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data")).toBe("/voz/piper_phonemize.data");
    expect(urlLocal("https://huggingface.co/diffusionstudio/piper-voices/resolve/main/x.onnx")).toBe("https://huggingface.co/diffusionstudio/piper-voices/resolve/main/x.onnx");
    expect(urlLocal("https://cdnjs.cloudflare.com/ajax/libs/outra/1.0/x.js")).toBe("https://cdnjs.cloudflare.com/ajax/libs/outra/1.0/x.js");
  });
});
