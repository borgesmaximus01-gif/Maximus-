import { beforeEach, describe, expect, it, vi } from "vitest";
import { ACABAMENTOS, _reiniciarTexturas, carregarAcabamento, urlDaTextura, type DepsTextura } from "../src/lib/texturas";

const img = { width: 1, height: 1, close() {} } as unknown as ImageBitmap;
const deps = (o: Partial<DepsTextura> = {}): DepsTextura => ({ ligada: () => true, baixar: async () => img, ...o });

describe("texturas abertas com queda para o material atual (rede simulada)", () => {
  beforeEach(() => _reiniciarTexturas());
  it("monta a URL só para nomes de ativo seguros", () => {
    expect(urlDaTextura("rock_boulder_dry")).toBe("https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/rock_boulder_dry/rock_boulder_dry_diff_1k.jpg");
    expect(urlDaTextura("../../etc/passwd")).toBeNull();
    expect(urlDaTextura("a b")).toBeNull();
    for (const a of ACABAMENTOS) if (a.ativo) expect(urlDaTextura(a.ativo)).not.toBeNull();
  });
  it("liso e desligado não baixam nada", async () => {
    const baixar = vi.fn(async () => img);
    expect(await carregarAcabamento("liso", deps({ baixar }))).toBeNull();
    expect(await carregarAcabamento("pedra", deps({ baixar, ligada: () => false }))).toBeNull();
    expect(baixar).not.toHaveBeenCalled();
  });
  it("carrega uma vez e reaproveita", async () => {
    const baixar = vi.fn(async () => img);
    expect(await carregarAcabamento("pedra", deps({ baixar }))).toBe(img);
    expect(await carregarAcabamento("pedra", deps({ baixar }))).toBe(img);
    expect(baixar).toHaveBeenCalledOnce();
  });
  it("falha vira null e desliga as texturas na sessão", async () => {
    const baixar = vi.fn(async () => { throw new Error("CORS"); });
    expect(await carregarAcabamento("madeira", deps({ baixar }))).toBeNull();
    expect(await carregarAcabamento("metal", deps())).toBeNull();
    expect(baixar).toHaveBeenCalledOnce();
  });
  it("tempo esgotado cancela e cai no liso", async () => {
    const baixar = (_u: string, s: AbortSignal) => new Promise<ImageBitmap>((_, rej) => s.addEventListener("abort", () => rej(new Error("abort"))));
    expect(await carregarAcabamento("pedra", deps({ baixar, tempoMs: 20 }))).toBeNull();
  });
});
