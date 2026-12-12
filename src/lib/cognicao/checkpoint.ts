import type { Checkpoint, EstadoReal, PlanoRetomada } from "./tipos";

/**
 * Retomada de uma tarefa longa SEM confiar só no histórico: cada passo "feito" tem uma prova (arquivo + hash). Ao retomar, a prova é
 * comparada com o estado real. Prova ausente ou diferente: o passo volta a ser refeito, junto com tudo que dependia dele
 * (foi construído sobre uma base que mudou). Passo "feito" sem prova é aceito, mas anotado como divergência. As decisões vão intactas.
 * O próximo passo é o primeiro, na ordem declarada, cujas dependências já estão realmente prontas.
 */
export function retomar(cp: Checkpoint, real: EstadoReal): PlanoRetomada {
  const por = new Map(cp.passos.map((p) => [p.id, p]));
  const invalidos = new Set<string>();
  const divergencias: string[] = [];
  for (const p of cp.passos) {
    if (p.status !== "feito") continue;
    if (!p.prova) {
      divergencias.push(`${p.id}: marcado como feito, mas sem prova para conferir`);
      continue;
    }
    const atual = real.arquivos[p.prova.caminho];
    if (atual === null || atual === undefined) {
      invalidos.add(p.id);
      divergencias.push(`${p.id}: o arquivo ${p.prova.caminho} não existe mais`);
    } else if (atual !== p.prova.hash) {
      invalidos.add(p.id);
      divergencias.push(`${p.id}: o arquivo ${p.prova.caminho} mudou desde que o passo foi concluído`);
    }
  }
  // propagação: quem depende de um passo inválido também perde a validade (ponto fixo, tolera ciclos)
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const p of cp.passos) if (p.status === "feito" && !invalidos.has(p.id) && p.deps.some((d) => invalidos.has(d))) (invalidos.add(p.id), (mudou = true));
  }
  const prontoDeVerdade = (id: string) => por.get(id)?.status === "feito" && !invalidos.has(id);
  const aFazer = cp.passos.filter((p) => p.status === "pendente" || invalidos.has(p.id));
  const proximo = aFazer.find((p) => p.deps.every(prontoDeVerdade))?.id ?? null;
  return { proximo, refazer: cp.passos.filter((p) => invalidos.has(p.id)).map((p) => p.id), divergencias, decisoes: [...cp.decisoes] };
}
