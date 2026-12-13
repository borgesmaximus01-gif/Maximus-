import os from "node:os";
import { readFileSync, statfsSync } from "node:fs";
import type { NoServidor } from "./capacidade";

const GiB = 1024 ** 3;
const r1 = (n: number) => Math.round(n * 10) / 10;

const lerLimite = (ler: () => string): number | null => {
  try {
    const n = Number(ler().trim());
    return Number.isFinite(n) && n > 0 && n < 2 ** 50 ? r1(n / GiB) : null;
  } catch {
    return null; // arquivo ausente
  }
};
// caminhos literais (e não em laço) para o empacotador não rastrear o projeto inteiro
const limiteCgroup = (): number | null =>
  lerLimite(() => readFileSync("/sys/fs/cgroup/memory.max", "utf8")) ?? lerLimite(() => readFileSync("/sys/fs/cgroup/memory/memory.limit_in_bytes", "utf8"));

async function atrasoLoop(): Promise<number> {
  const t0 = performance.now();
  await new Promise<void>((r) => setImmediate(r));
  return Math.round((performance.now() - t0) * 100) / 100;
}

/** Mede este servidor agora. Não lê variáveis de ambiente além da região. */
export async function medirServidor(): Promise<NoServidor> {
  let livre: number | null = null;
  let total: number | null = null;
  try {
    const s = statfsSync(os.tmpdir());
    livre = r1((s.bavail * s.bsize) / 1e9);
    total = r1((s.blocks * s.bsize) / 1e9);
  } catch {
    /* sem statfs */
  }
  return {
    origem: "servidor",
    plataforma: `${os.platform()}/${os.arch()}`,
    node: process.versions.node,
    regiao: process.env.VERCEL_REGION ?? null,
    nucleos: os.availableParallelism?.() ?? os.cpus().length,
    ramTotalGiB: r1(os.totalmem() / GiB),
    ramLimiteGiB: limiteCgroup(),
    ramLivreGiB: r1(os.freemem() / GiB),
    heapUsadoMiB: Math.round(process.memoryUsage().heapUsed / 1024 ** 2),
    discoTmpLivreGB: livre,
    discoTmpTotalGB: total,
    atrasoLoopMs: await atrasoLoop(),
    medidoEm: Date.now(),
  };
}
