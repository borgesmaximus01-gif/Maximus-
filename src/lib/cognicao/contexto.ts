import type { ItemContexto } from "./tipos";

/**
 * Montagem de contexto por tarefa: em vez de mandar todo o histórico (ou só o final dele), escolhe o que cabe no orçamento de tokens.
 *  1. Decisões, requisitos e restrições são FIXADOS: sobrevivem à compactação, por mais antigos que sejam (repetições entram uma vez só).
 *  2. A mensagem mais recente é mantida quando tem a ver com o pedido (é o pedido em andamento); se não tem, compete como as outras.
 *  3. O resto compete por pontuação: relevância ao pedido (palavras em comum, ignorando acento e flexão grosseira) + tipo + recência.
 *  4. Sem relevância, só entram as mensagens mais recentes (continuidade da conversa); blocos enormes e irrelevantes ficam de fora.
 * É um ranking lexical barato. Para busca semântica de verdade, a pontuação de relevância pode ser trocada por embeddings (neural/embeddings.ts).
 */
const PARADAS = new Set("para com uma uns umas que por mais mas como sobre este esta isso essa esse pelo pela dos das nos nas entre ate sem seu sua ser foi sao tem tinha onde quando qual quais sera".split(" "));
const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
export function termos(texto: string): Set<string> {
  return new Set(
    (norm(texto).match(/[a-z0-9]+/g) ?? []).filter((w) => (w.length >= 3 || /^\d+$/.test(w)) && !PARADAS.has(w)).map((w) => (w.length > 5 ? w.slice(0, 5) : w)),
  );
}

const FIXOS = new Set<ItemContexto["tipo"]>(["decisao", "requisito", "restricao"]);
const PESO_TIPO: Record<ItemContexto["tipo"], number> = { decisao: 3, requisito: 3, restricao: 3, pendencia: 1.2, resultado: 0.8, mensagem: 0.2 };
const RECENTES_SEM_RELEVANCIA = 3;

export function montarContexto(itens: ItemContexto[], pedido: string, orcamento: number): string[] {
  const alvo = termos(pedido);
  // repetições: fica a mais recente
  const unicos = new Map<string, ItemContexto>();
  for (const i of [...itens].sort((a, b) => a.quando - b.quando)) unicos.set(`${i.tipo}|${norm(i.texto).replace(/\s+/g, " ").trim()}`, i);
  const lista = [...unicos.values()];
  const escolhidos: ItemContexto[] = [];
  let gasto = 0;
  const cabe = (i: ItemContexto) => gasto + i.tokens <= orcamento;
  const pegar = (i: ItemContexto) => {
    escolhidos.push(i);
    gasto += i.tokens;
  };

  // 1. fixos (se nem eles couberem, os mais recentes ganham)
  for (const i of lista.filter((x) => FIXOS.has(x.tipo)).sort((a, b) => b.quando - a.quando)) if (cabe(i)) pegar(i);
  // 2. a mensagem mais recente de todas
  const maisRecente = [...lista].sort((a, b) => b.quando - a.quando)[0];
  const temAVer = (i: ItemContexto) => [...termos(i.texto)].some((w) => alvo.has(w));
  if (maisRecente && !escolhidos.includes(maisRecente) && temAVer(maisRecente) && cabe(maisRecente)) pegar(maisRecente);

  // 3. o restante por pontuação
  const resto = lista.filter((i) => !escolhidos.includes(i));
  const maxQuando = Math.max(1, ...lista.map((i) => i.quando));
  const recentes = new Set([...resto].sort((a, b) => b.quando - a.quando).slice(0, RECENTES_SEM_RELEVANCIA));
  const pontuado = resto
    .map((i) => {
      const t = termos(i.texto);
      let comuns = 0;
      for (const w of t) if (alvo.has(w)) comuns++;
      const relevancia = alvo.size ? comuns / Math.sqrt(alvo.size * Math.max(1, t.size)) : 0;
      return { i, relevancia, nota: relevancia * 4 + PESO_TIPO[i.tipo] + i.quando / maxQuando };
    })
    .filter((x) => x.relevancia > 0 || recentes.has(x.i))
    .sort((a, b) => b.nota - a.nota);
  for (const { i } of pontuado) if (cabe(i)) pegar(i);
  return escolhidos.sort((a, b) => a.quando - b.quando).map((i) => i.id);
}
