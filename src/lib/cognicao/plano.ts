import type { NoPlano, ResultadoPlano } from "./tipos";

const vazio = (erro: NonNullable<ResultadoPlano["erro"]>): ResultadoPlano => ({ ok: false, erro, ordem: [], camadas: [], caminhoCritico: [], duracaoCritica: 0 });

/**
 * Grafo de dependências de um plano: ordem válida, grupos que podem rodar ao mesmo tempo e caminho crítico.
 * Recusa identificador repetido, dependência inexistente e ciclo (em vez de "dar um jeito"), porque um plano assim não termina.
 * Cada tarefa vai para a camada mais cedo possível (profundidade = 1 + maior profundidade das dependências), que é o máximo de paralelismo.
 */
export function planejar(tarefas: NoPlano[]): ResultadoPlano {
  const por = new Map<string, NoPlano>();
  for (const t of tarefas) {
    if (por.has(t.id)) return vazio("id_duplicado");
    por.set(t.id, t);
  }
  for (const t of tarefas) for (const d of t.deps) if (!por.has(d)) return vazio("dependencia_ausente");

  const faltam = new Map(tarefas.map((t) => [t.id, new Set(t.deps).size]));
  const filhos = new Map<string, string[]>(tarefas.map((t) => [t.id, []]));
  for (const t of tarefas) for (const d of new Set(t.deps)) filhos.get(d)!.push(t.id);

  const profundidade = new Map<string, number>();
  const fim = new Map<string, number>();
  const anterior = new Map<string, string | undefined>();
  const ordem: string[] = [];
  let prontos = tarefas.filter((t) => faltam.get(t.id) === 0).map((t) => t.id);
  while (prontos.length) {
    const proximos: string[] = [];
    for (const id of prontos) {
      const t = por.get(id)!;
      let d = 0;
      let melhor = 0;
      let via: string | undefined;
      for (const x of new Set(t.deps)) {
        d = Math.max(d, profundidade.get(x)! + 1);
        if (via === undefined || fim.get(x)! > melhor) {
          melhor = fim.get(x)!;
          via = x;
        }
      }
      profundidade.set(id, d);
      fim.set(id, melhor + t.custo);
      anterior.set(id, via);
      ordem.push(id);
      for (const f of filhos.get(id)!) if (faltam.set(f, faltam.get(f)! - 1).get(f) === 0) proximos.push(f);
    }
    prontos = proximos;
  }
  if (ordem.length !== tarefas.length) return vazio("ciclo");

  const camadas: string[][] = [];
  for (const id of ordem) (camadas[profundidade.get(id)!] ??= []).push(id);

  let ultimo: string | undefined;
  for (const id of ordem) if (ultimo === undefined || fim.get(id)! > fim.get(ultimo)!) ultimo = id;
  const caminhoCritico: string[] = [];
  for (let x = ultimo; x !== undefined; x = anterior.get(x)) caminhoCritico.unshift(x);
  return { ok: true, ordem, camadas, caminhoCritico, duracaoCritica: ultimo === undefined ? 0 : fim.get(ultimo)! };
}
