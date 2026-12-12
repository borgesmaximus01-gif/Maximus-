import { lerChaveKaggle } from "./cerebroia";

/**
 * Nó Kaggle: um notebook do Kaggle (GPU grátis) serve um modelo aberto e o Max o chama como mais uma voz do conselho.
 * Este arquivo cuida do que o navegador e o servidor sabem sobre o nó: a identidade derivada do token, o estado real de hardware
 * que o próprio nó mede e a atualização do endereço, que muda a cada sessão. Nada aqui inventa números: tudo vem do nó.
 */

/** Hardware medido pelo nó dentro do Kaggle (nvidia-smi, /proc/meminfo, df). Memórias de nós diferentes NÃO são somadas nem compartilhadas. */
export type HardwareNo = {
  gpus: { nome: string; vram_mib: number }[];
  ram_mib: number;
  disco_trabalho_gib: number | null;
  cpus: number;
};
export type EstadoNo = {
  vivo: boolean;
  modelo?: string;
  backend?: string;
  hardware?: HardwareNo;
  /** segundos desde que a sessão do Kaggle começou */
  sessao_s?: number;
  /** teto de sessão que o nó se impôs, em horas */
  sessao_max_h?: number;
};

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
async function sha(txt: string) {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(txt)));
}
/** Identificação no registro: o nó (Python) calcula igual. O token em si nunca vai ao registro. */
export async function identidadeNo(token: string): Promise<{ id: string; auth: string }> {
  return { id: (await sha(`maximus-no-id:${token}`)).slice(0, 32), auth: await sha(`maximus-no-auth:${token}`) };
}

/** Só aceita estado com a forma esperada e números plausíveis (o nó é de fora: nada dele é confiável). */
export function lerEstado(j: unknown): EstadoNo {
  const o = (j ?? {}) as Record<string, unknown>;
  const n = (x: unknown, max: number) => (typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= max ? x : undefined);
  const s = (x: unknown) => (typeof x === "string" ? x.slice(0, 80) : undefined);
  const h = (o.hardware ?? {}) as Record<string, unknown>;
  const gpus = Array.isArray(h.gpus)
    ? h.gpus.slice(0, 8).flatMap((g) => {
        const r = g as Record<string, unknown>;
        const v = n(r.vram_mib, 1_000_000);
        return v === undefined ? [] : [{ nome: s(r.nome) ?? "GPU", vram_mib: v }];
      })
    : [];
  const ram = n(h.ram_mib, 100_000_000);
  return {
    vivo: o.vivo === true,
    modelo: s(o.modelo),
    backend: s(o.backend),
    hardware: ram === undefined ? undefined : { gpus, ram_mib: ram, disco_trabalho_gib: n(h.disco_trabalho_gib, 100_000) ?? null, cpus: n(h.cpus, 1024) ?? 0 },
    sessao_s: n(o.sessao_s, 10_000_000),
    sessao_max_h: n(o.sessao_max_h, 1000),
  };
}

/** Texto honesto sobre o que o nó tem, sem somar com outros nós. */
export function resumoHardware(h: HardwareNo): string {
  const gib = (m: number) => (m / 1024).toFixed(1).replace(".", ",");
  const vram = h.gpus.reduce((t, g) => t + g.vram_mib, 0);
  const gpus = h.gpus.length ? `${h.gpus.length}× ${h.gpus[0].nome} (${gib(vram)} GiB de VRAM no total, separada em placas)` : "sem GPU";
  return `${gpus}; RAM ${gib(h.ram_mib)} GiB; ${h.cpus} CPUs${h.disco_trabalho_gib !== null ? `; disco de trabalho ${h.disco_trabalho_gib.toFixed(0)} GiB` : ""}. É a memória deste nó, não compartilhada com outros.`;
}

/** Pergunta ao servidor do Max se o nó responde agora (o servidor é quem fala com o túnel). */
export async function sondarNo(chave: string, sinal?: AbortSignal): Promise<EstadoNo> {
  try {
    const r = await fetch("/api/no", { method: "POST", signal: sinal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "sondar", chave }) });
    if (!r.ok) return { vivo: false };
    return lerEstado(await r.json());
  } catch {
    return { vivo: false };
  }
}

/**
 * O endereço do túnel muda a cada sessão. Com o registro ligado no servidor (Vercel Blob), o nó anuncia o endereço novo
 * e o navegador o busca pelo token. Devolve a chave `ENDEREÇO|TOKEN` atualizada, ou null se não houver registro/mudança.
 */
export async function enderecoAtual(chave: string, sinal?: AbortSignal): Promise<string | null> {
  const no = lerChaveKaggle(chave);
  const token = no?.token ?? chave.split("|")[1];
  if (!token || !/^[A-Za-z0-9_-]{24,128}$/.test(token)) return null;
  try {
    const { id, auth } = await identidadeNo(token);
    const r = await fetch("/api/no", { method: "POST", signal: sinal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "ler", id, auth }) });
    if (!r.ok) return null;
    const j = (await r.json()) as { url?: unknown };
    if (typeof j.url !== "string") return null;
    const nova = `${j.url}|${token}`;
    return lerChaveKaggle(nova) && nova !== chave ? nova : null;
  } catch {
    return null;
  }
}
