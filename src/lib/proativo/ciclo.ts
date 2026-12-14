import { proximaExecucao } from "./cron";
import { alternarRotina, devidas, gravarAlertas, gravarRotinas, lerAlertas, lerRotinas, registrarExecucao, type Alerta } from "./rotinas";
import { executarRotina, type Contexto } from "./executar";

type Disco = Pick<Storage, "getItem" | "setItem">;

/**
 * Um passo do relógio: lê o armazenamento (a fonte da verdade, então várias abas e reinicializações não perdem estado), executa o que venceu,
 * grava o resultado e devolve os alertas novos. Execuções perdidas viram uma só (com a contagem). Chamado a cada 30 s e ao abrir o app.
 */
export async function devidasAgora(ctx: Contexto, disco?: Disco): Promise<{ executadas: string[]; novosAlertas: Alerta[] }> {
  const agora = ctx.agora.getTime();
  let rotinas = lerRotinas(disco);
  // rotina ativa sem próxima (execução interrompida no meio ou recém-reativada): reagenda a partir de agora
  if (rotinas.some((r) => r.ativa && r.proxima === null)) { rotinas = rotinas.map((r) => (r.ativa && r.proxima === null ? { ...r, proxima: proximaExecucao(r.cron, agora) } : r)); gravarRotinas(rotinas, disco); }
  let alertas = lerAlertas(disco);
  const antes = alertas.length;
  const executadas: string[] = [];
  for (const { rotina, perdidas } of devidas(rotinas, agora)) {
    // reserva a execução ANTES de rodar: se outra aba ler agora, não repete
    rotinas = rotinas.map((r) => (r.id === rotina.id ? { ...r, proxima: null } : r));
    gravarRotinas(rotinas, disco);
    const res = await executarRotina(rotina, ctx).catch((e) => ({ ok: false, resumo: e instanceof Error ? e.message.slice(0, 300) : "falhou" }));
    // relê: o dono pode ter apagado ou pausado a rotina durante a execução
    rotinas = lerRotinas(disco);
    alertas = lerAlertas(disco);
    if (!rotinas.some((r) => r.id === rotina.id)) continue;
    const r = registrarExecucao(rotinas, alertas, rotina.id, res, perdidas, agora);
    rotinas = r.rotinas;
    alertas = r.alertas;
    gravarRotinas(rotinas, disco);
    gravarAlertas(alertas, disco);
    executadas.push(rotina.nome);
  }
  return { executadas, novosAlertas: alertas.slice(0, Math.max(0, alertas.length - antes)) };
}
export const alertasDe = lerAlertas;
export { alternarRotina };
