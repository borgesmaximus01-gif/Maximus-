import { describe, expect, it } from "vitest";
import { linhas, resumir, type NoAparelho, type NoServidor } from "@/lib/nucleo/capacidade";
import { medirServidor } from "@/lib/nucleo/capacidadeServidor";

const serv = (o: Partial<NoServidor> = {}): NoServidor => ({ origem: "servidor", plataforma: "linux/x64", node: "26", regiao: null, nucleos: 2, ramTotalGiB: 8, ramLimiteGiB: 2, ramLivreGiB: 1, heapUsadoMiB: 50, discoTmpLivreGB: 0.4, discoTmpTotalGB: 0.5, atrasoLoopMs: 0.1, medidoEm: 1, ...o });
const ap: NoAparelho = { origem: "aparelho", nucleos: 8, ramGiB: 8, usadoMB: 10, cotaMB: 5000, gpu: null, benchMs: 20, latenciaApiMs: 30 };

describe("capacidade real", () => {
  it("não soma RAM como se fosse compartilhada nem declara meta atingida sem medir", () => {
    const r = resumir({ servidor: serv(), aparelho: ap });
    expect(r.atingeRam).toBe(false);
    expect(r.atingeDisco).toBe(false);
    expect(r.ramMedidaGiB).toBe(8);
    expect(r.avisos.join(" ")).toMatch(/não é RAM compartilhada/);
  });
  it("só atinge a meta se um nó medido a alcança", () => {
    expect(resumir({ servidor: serv({ ramLimiteGiB: 64 }), aparelho: null }).atingeRam).toBe(true);
    expect(resumir({ servidor: serv({ ramLimiteGiB: null, ramTotalGiB: 128 }), aparelho: null }).avisos.join(" ")).toMatch(/limite do contêiner/);
  });
  it("sem servidor avisa e marca como não medido; GPU e provedores ficam 'não medido'", () => {
    const r = resumir({ servidor: null, aparelho: null });
    expect(r.avisos.join(" ")).toMatch(/não respondeu/);
    const l = linhas(null, ap);
    expect(l.find((x) => x.nome.startsWith("VRAM"))?.origem).toBe("nao-medido");
    expect(l.find((x) => x.nome === "Aparelho: GPU")?.origem).toBe("nao-medido");
    expect(l.find((x) => x.nome === "Servidor")?.valor).toMatch(/sem resposta/);
  });
  it("mede este processo de verdade", async () => {
    const m = await medirServidor();
    expect(m.nucleos).toBeGreaterThan(0);
    expect(m.ramTotalGiB).toBeGreaterThan(0);
    expect(m.heapUsadoMiB).toBeGreaterThan(0);
    expect(JSON.stringify(m)).not.toMatch(/KEY|TOKEN|SECRET/i);
  });
});
