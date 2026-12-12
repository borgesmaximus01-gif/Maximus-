import { lerProjetosArmazenados, lerServidores } from "./armazem";
import { lerGanchos } from "./ganchos";
import { paraEnvio } from "./projetos";

/** O que o navegador do dono manda junto com um pedido ao agente. Ganchos corrompidos viram uma regra que bloqueia tudo, nunca "sem regras". */
export function extensoesParaEnvio() {
  const g = lerGanchos();
  const ganchos = g === null ? [{ id: "corrompido", quando: "antes" as const, ferramenta: "*", acao: "bloquear" as const, motivo: "as regras do dono estão ilegíveis" }] : g;
  const mcp = lerServidores();
  const projeto = paraEnvio(lerProjetosArmazenados());
  return { ...(ganchos.length ? { ganchos } : {}), ...(mcp.length ? { mcp } : {}), ...(projeto ? { projeto } : {}) };
}
