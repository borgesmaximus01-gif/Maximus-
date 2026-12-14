import { atrasadas, dataBR, horarioLivre } from "../agenda";
import type { State } from "../store";
import { gravarUltimo, lerConfig, montarDigest, type Fontes } from "../digest";
import type { Resultado, Rotina } from "./rotinas";

export type Contexto = {
  agora: Date;
  state: State;
  /** compromissos, e-mails e notícias já lidos pelo chamador (ou indefinido se a fonte não está conectada) */
  fontes?: () => Promise<Fontes>;
  /** executa um pedido no agente e devolve o texto final; lança se falhar */
  agente?: (pedido: string, agente?: string) => Promise<string>;
  /** notas do projeto ativo, para a ação "projeto" */
  projeto?: { nome: string; notas: string[] };
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/**
 * Executa uma rotina e devolve o resultado. Nada aqui inventa: falta de fonte ou de IA vira `ok: false` com o motivo.
 * "atrasadas": só avisa de cada tarefa atrasada UMA vez (o estado guarda os ids já avisados) e sugere o próximo horário livre.
 */
export async function executarRotina(r: Rotina, c: Contexto): Promise<Resultado> {
  const hoje = iso(c.agora);
  if (r.acao === "atrasadas") {
    const jaAvisadas = new Set((r.estado.avisadas ?? "").split(",").filter(Boolean));
    const at = atrasadas(c.state, hoje);
    const novas = at.filter((t) => !jaAvisadas.has(t.id));
    const alertas = novas.slice(0, 5).map((t) => {
      const livre = horarioLivre(c.state, hoje, t.dur ?? 30, c.agora.getHours() * 60 + c.agora.getMinutes() + 15);
      return { titulo: `Atrasada: ${t.texto}`, detalhe: `Era para ${dataBR(t.data)}${t.hora ? ` às ${t.hora}` : ""}. ${livre ? `Sugestão: refazer hoje às ${livre}.` : "Sem horário livre hoje: sugiro mover para amanhã ou dividir."}` };
    });
    return { ok: true, resumo: at.length ? `${at.length} atrasada(s), ${alertas.length} aviso(s) novo(s).` : "Nada atrasado.", estado: { avisadas: at.map((t) => t.id).slice(0, 40).join(",") }, alertas };
  }
  if (r.acao === "digest") {
    let fontes: Fontes = {};
    try { fontes = (await c.fontes?.()) ?? {}; } catch { /* fonte fora do ar: o digest marca como não conectada */ }
    const d = montarDigest({ agora: c.agora, state: c.state, config: lerConfig(), fontes });
    gravarUltimo(d);
    return { ok: true, resumo: `Digest de ${d.data} gerado (${d.conflitos.length} conflito(s)).`, alertas: [{ titulo: d.titulo, detalhe: d.falado.slice(0, 500) }, ...d.conflitos.slice(0, 3).map((x) => ({ titulo: `Conflito: ${x.a} × ${x.b}`, detalhe: `${x.entre}, às ${x.quando}` }))] };
  }
  if (!c.agente) return { ok: false, resumo: "Sem IA conectada para esta rotina (Conexões → Conselho de IAs)." };
  const pedido = r.acao === "projeto" ? `Acompanhe o projeto "${c.projeto?.nome ?? "ativo"}". Notas guardadas:\n${(c.projeto?.notas ?? []).map((n) => `- ${n}`).join("\n") || "(nenhuma)"}\n\nTarefa: ${r.pedido}\nDiga o que mudou, o que está atrasado e o próximo passo.` : (r.pedido ?? "");
  try {
    const texto = (await c.agente(pedido, r.agente)).trim();
    if (!texto) return { ok: false, resumo: "O agente não devolveu resposta." };
    return { ok: true, resumo: texto.slice(0, 500), estado: { ultimoResultado: texto.slice(0, 380) }, alertas: [{ titulo: r.nome, detalhe: texto.slice(0, 500) }] };
  } catch (e) {
    return { ok: false, resumo: e instanceof Error ? e.message.slice(0, 300) : "A execução falhou." };
  }
}
