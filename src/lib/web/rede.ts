import { isIP } from "node:net";

/**
 * Regras de rede do leitor da web. Funções puras: decidem se um endereço ou URL pode ser acessado pelo servidor.
 * O objetivo é impedir SSRF: o leitor só alcança a internet pública, nunca a máquina, a rede interna ou serviços de metadados.
 */

/** IPv4 em 4 octetos, ou null. */
function v4(ip: string): number[] | null {
  const p = ip.split(".");
  if (p.length !== 4) return null;
  const n = p.map((x) => (/^\d{1,3}$/.test(x) ? Number(x) : NaN));
  return n.every((x) => x >= 0 && x <= 255) ? n : null;
}

/** IPv6 em 8 grupos de 16 bits (aceita "::" e cauda IPv4), ou null. */
export function expandirV6(ip: string): number[] | null {
  let s = ip.toLowerCase();
  const zona = s.indexOf("%");
  if (zona >= 0) s = s.slice(0, zona);
  const cauda = /(\d+\.\d+\.\d+\.\d+)$/.exec(s);
  if (cauda) {
    const q = v4(cauda[1]);
    if (!q) return null;
    s = s.slice(0, s.length - cauda[1].length) + ((q[0] << 8) | q[1]).toString(16) + ":" + ((q[2] << 8) | q[3]).toString(16);
  }
  const dupla = s.split("::");
  if (dupla.length > 2) return null;
  const parse = (t: string) => (t === "" ? [] : t.split(":"));
  const a = parse(dupla[0]);
  const b = dupla.length === 2 ? parse(dupla[1]) : [];
  if (dupla.length === 1 && a.length !== 8) return null;
  if (dupla.length === 2 && a.length + b.length > 7) return null;
  const meio = dupla.length === 2 ? new Array(8 - a.length - b.length).fill("0") : [];
  const g = [...a, ...meio, ...b];
  if (g.length !== 8) return null;
  const out = g.map((x) => (/^[0-9a-f]{1,4}$/.test(x) ? parseInt(x, 16) : NaN));
  return out.every((x) => Number.isInteger(x)) ? out : null;
}

function v4Publico(o: number[]): boolean {
  const [a, b, c] = o;
  if (a === 0 || a === 10 || a === 127) return false;
  if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
  if (a === 169 && b === 254) return false; // link-local / metadados de nuvem
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false;
  if (a === 192 && b === 88 && c === 99) return false;
  if (a === 192 && b === 168) return false;
  if (a === 198 && (b === 18 || b === 19)) return false;
  if (a === 198 && b === 51 && c === 100) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a >= 224) return false; // multicast e reservados
  return true;
}

/** True só para endereços da internet pública (v4 ou v6). Qualquer dúvida, falso. */
export function ipPublico(ip: string): boolean {
  const fam = isIP(ip);
  if (fam === 4) {
    const o = v4(ip);
    return o ? v4Publico(o) : false;
  }
  if (fam === 6) {
    const g = expandirV6(ip);
    if (!g) return false;
    if (g.every((x) => x === 0)) return false; // ::
    if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return false; // ::1
    const embutido = [g[6] >> 8, g[6] & 255, g[7] >> 8, g[7] & 255];
    if (g.slice(0, 5).every((x) => x === 0) && g[5] === 0xffff) return v4Publico(embutido); // ::ffff:a.b.c.d
    if (g.slice(0, 6).every((x) => x === 0)) return false; // ::a.b.c.d (compatível, obsoleto)
    if (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0)) return v4Publico(embutido); // NAT64
    if (g[0] === 0x2002) return false; // 6to4
    if (g[0] === 0x2001 && (g[1] === 0 || g[1] === 0xdb8)) return false; // Teredo e documentação
    if (g[0] === 0x100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return false; // descarte
    if ((g[0] & 0xfe00) === 0xfc00) return false; // ULA
    if ((g[0] & 0xffc0) === 0xfe80) return false; // link-local
    if ((g[0] & 0xffc0) === 0xfec0) return false; // site-local
    if ((g[0] & 0xff00) === 0xff00) return false; // multicast
    return (g[0] & 0xe000) === 0x2000; // só unicast global (2000::/3)
  }
  return false;
}

export type UrlOk = { url: URL } | { erro: string };

/** Valida uma URL pedida pelo usuário: http(s), porta padrão, sem credenciais, sem nome interno, sem IP privado. */
export function validarUrl(entrada: string, portasExtras: number[] = []): UrlOk {
  if (typeof entrada !== "string" || entrada.length > 2000 || entrada.length < 4) return { erro: "Endereço inválido." };
  let u: URL;
  try {
    u = new URL(entrada.trim());
  } catch {
    return { erro: "Endereço inválido." };
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return { erro: "Só aceito endereços http e https." };
  if (u.username || u.password) return { erro: "Endereços com usuário e senha não são aceitos." };
  const porta = u.port === "" ? (u.protocol === "https:" ? 443 : 80) : Number(u.port);
  if (porta !== 80 && porta !== 443 && !portasExtras.includes(porta)) return { erro: "Só aceito as portas 80 e 443." };
  let host = u.hostname.toLowerCase();
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  if (host.endsWith(".")) host = host.slice(0, -1);
  if (!host) return { erro: "Endereço inválido." };
  if (isIP(host)) return ipPublico(host) ? { url: u } : { erro: "Esse endereço não é público." };
  // nomes: precisa ter ponto e não pode ser de rede local
  if (!host.includes(".") || /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|private|test|invalid|example)$/.test(host)) {
    return { erro: "Esse endereço não é público." };
  }
  // formas numéricas que o resolvedor poderia interpretar como IP (ex.: 0x7f.1, 127.1)
  if (/^[0-9x.]+$/i.test(host)) return { erro: "Esse endereço não é público." };
  return { url: u };
}
