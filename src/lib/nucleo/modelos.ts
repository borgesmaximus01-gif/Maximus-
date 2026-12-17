import { PROVEDORES, type ProvedorId } from "../cerebroia";
import { chaveMetrica, type Prior } from "./metricas";

/**
 * Inventário dos modelos que o catálogo do MAXIMUS conhece (os mesmos que o usuário configura em Conselho de IAs).
 * ATENÇÃO: `prior` é PALPITE inicial (classe de tamanho e fama do modelo), NÃO medição. Ele só vale até haver
 * chamadas reais; depois disso o roteador usa o que foi medido (metricas.ts). Um modelo só é "ok" depois de responder
 * de verdade; "cadastrado" não significa funcionando.
 */
export type Especialidade = "raciocinio" | "codigo" | "rapido" | "geral" | "longo";
export type Perfil = { prov: ProvedorId; id: string; rotulo: string; params: string; pago: boolean; esp: Especialidade[]; prior: Prior };

/** Palpite por família de modelo. lat em ms para uma resposta curta. */
function palpite(id: string): { esp: Especialidade[]; prior: Prior } {
  const m = id.toLowerCase();
  if (/lightning|nano|flash-lite|20b|8b|1b/.test(m)) return { esp: ["rapido", "geral"], prior: { disp: 0.85, lat: 3000, qual: 0.55 } };
  if (/kimi-k3|deepseek-v4-pro/.test(m)) return { esp: ["raciocinio", "codigo", "longo"], prior: { disp: 0.6, lat: 40000, qual: 0.9 } };
  if (/kimi-k2/.test(m)) return { esp: ["raciocinio", "codigo"], prior: { disp: 0.7, lat: 25000, qual: 0.82 } };
  if (/ultra/.test(m)) return { esp: ["raciocinio", "geral", "longo"], prior: { disp: 0.75, lat: 30000, qual: 0.85 } };
  if (/ling/.test(m)) return { esp: ["geral", "raciocinio"], prior: { disp: 0.7, lat: 20000, qual: 0.75 } };
  if (/gpt-oss-120b|super/.test(m)) return { esp: ["raciocinio", "codigo", "geral"], prior: { disp: 0.85, lat: 9000, qual: 0.78 } };
  if (/gemini/.test(m)) return { esp: ["geral", "longo", "rapido"], prior: { disp: 0.85, lat: 6000, qual: 0.75 } };
  if (/llama-3\.3/.test(m)) return { esp: ["geral", "rapido"], prior: { disp: 0.85, lat: 4000, qual: 0.65 } };
  return { esp: ["geral"], prior: { disp: 0.6, lat: 20000, qual: 0.6 } };
}

/** Está no OpenRouter com sufixo pago ou marcado como pago no rótulo: fora da seleção automática (regra R$ 0,00). */
const ehPago = (rotulo: string, id: string, prov: ProvedorId) => /pago/i.test(rotulo) || (prov === "openrouter" && !/:free$/.test(id) && id !== "openrouter/free");

export const INVENTARIO: Perfil[] = (Object.keys(PROVEDORES) as ProvedorId[]).flatMap((prov) =>
  (PROVEDORES[prov].sugestoes as readonly { id: string; rotulo: string; params: string }[]).map((s) => {
    const p = palpite(s.id);
    return { prov, id: s.id, rotulo: s.rotulo, params: s.params, pago: ehPago(s.rotulo, s.id, prov), ...p };
  }),
);

export function perfilDe(prov: ProvedorId, modelo: string): Perfil {
  return INVENTARIO.find((p) => p.prov === prov && p.id === modelo) ?? { prov, id: modelo, rotulo: modelo.split("/").pop() ?? modelo, params: "?", pago: false, ...palpite(modelo) };
}

/** Palpite a partir da chave de métrica (`host|modelo`). */
export function priorDaChave(k: string): Prior {
  const [, ...resto] = k.split("|");
  return palpite(resto.join("|")).prior;
}
export const chaveDoPerfil = (p: Perfil) => chaveMetrica(PROVEDORES[p.prov].base, p.id);
