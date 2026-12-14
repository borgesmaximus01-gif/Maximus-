import { MODELOS_LOCAIS, type ModeloLocalId } from "../llmlocal";

/**
 * O que o navegador deixa saber do aparelho. Limites reais: não existe leitura de VRAM nem de uso de GPU no navegador.
 * `deviceMemory` é arredondado e limitado a 8 GB pelo Chrome; `maxBufferSize` do WebGPU é só um indício do que cabe na GPU.
 * Por isso a recomendação de modelo é uma ESTIMATIVA conservadora, e o painel diz isso.
 */
export type Hardware = {
  nucleos: number | null;
  memoriaGB: number | null;
  memoriaTetoChrome: boolean;
  gpu: { disponivel: boolean; nome: string | null; maxBufferGB: number | null; f16: boolean };
  navegador: string;
};
type Adaptador = { info?: { vendor?: string; architecture?: string; device?: string; description?: string }; limits?: { maxBufferSize?: number }; features?: { has(n: string): boolean } };
type NavLike = { hardwareConcurrency?: number; deviceMemory?: number; userAgent?: string; gpu?: { requestAdapter(): Promise<Adaptador | null> } };

export async function detectarHardware(nav: NavLike | undefined = typeof navigator === "undefined" ? undefined : (navigator as unknown as NavLike)): Promise<Hardware> {
  const base: Hardware = { nucleos: nav?.hardwareConcurrency ?? null, memoriaGB: nav?.deviceMemory ?? null, memoriaTetoChrome: nav?.deviceMemory === 8, gpu: { disponivel: false, nome: null, maxBufferGB: null, f16: false }, navegador: (nav?.userAgent ?? "").slice(0, 120) };
  if (!nav?.gpu) return base;
  try {
    const a = await nav.gpu.requestAdapter();
    if (!a) return base;
    const nome = [a.info?.vendor, a.info?.architecture, a.info?.device || a.info?.description].filter(Boolean).join(" ").slice(0, 80) || null;
    return { ...base, gpu: { disponivel: true, nome, maxBufferGB: a.limits?.maxBufferSize ? Math.round((a.limits.maxBufferSize / 2 ** 30) * 10) / 10 : null, f16: !!a.features?.has("shader-f16") } };
  } catch { return base; }
}

const GB_NECESSARIO: Record<ModeloLocalId, number> = { "Llama-3.2-1B-Instruct-q4f16_1-MLC": 0.9, "Qwen2.5-1.5B-Instruct-q4f16_1-MLC": 1.6, "Qwen2.5-3B-Instruct-q4f16_1-MLC": 2.5, "Qwen3-4B-q4f16_1-MLC": 3.4, "Qwen3-8B-q4f16_1-MLC": 5.7 };
export type Cabe = { id: ModeloLocalId; nome: string; precisaGB: number; cabe: "sim" | "talvez" | "nao"; porque: string };

/** Quais modelos do navegador provavelmente cabem. Sem WebGPU nenhum cabe. Na dúvida, "talvez" (nunca promete). */
export function modelosQueCabem(hw: Hardware): Cabe[] {
  return MODELOS_LOCAIS.map((m) => {
    const precisa = GB_NECESSARIO[m.id];
    if (!hw.gpu.disponivel) return { id: m.id, nome: m.nome, precisaGB: precisa, cabe: "nao" as const, porque: "este navegador não tem WebGPU" };
    const buf = hw.gpu.maxBufferGB;
    const ram = hw.memoriaGB;
    if (buf !== null && buf < precisa * 0.5) return { id: m.id, nome: m.nome, precisaGB: precisa, cabe: "nao" as const, porque: `o maior bloco da GPU (${buf} GB) é pequeno para ele` };
    if (ram !== null && !hw.memoriaTetoChrome && ram < precisa + 1) return { id: m.id, nome: m.nome, precisaGB: precisa, cabe: "nao" as const, porque: `o aparelho informa ${ram} GB de memória` };
    const folga = (buf ?? 2) >= precisa * 1.5 && (ram === null || ram >= precisa + 2 || hw.memoriaTetoChrome);
    return { id: m.id, nome: m.nome, precisaGB: precisa, cabe: folga ? ("sim" as const) : ("talvez" as const), porque: folga ? "a GPU e a memória informadas têm folga" : "o navegador não informa o suficiente para garantir: teste" };
  });
}
/** O maior modelo marcado "sim"; senão o maior "talvez"; senão null. */
export function recomendado(c: Cabe[]): Cabe | null {
  const por = (x: Cabe["cabe"]) => [...c].filter((m) => m.cabe === x).sort((a, b) => b.precisaGB - a.precisaGB)[0];
  const sim = por("sim");
  if (sim) return sim;
  const talvez = [...c].filter((m) => m.cabe === "talvez").sort((a, b) => a.precisaGB - b.precisaGB)[0];
  return talvez ?? null;
}
