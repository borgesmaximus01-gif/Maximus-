/**
 * Inventário de capacidade REAL (Estatuto §5): só o que foi medido agora, neste servidor e neste aparelho.
 * Não soma memória de nós distintos como se fosse RAM compartilhada e não conta recurso não provisionado.
 */
export const META = { ramGiB: 64, discoGB: 240 } as const;

export type NoServidor = {
  origem: "servidor";
  plataforma: string;
  node: string;
  regiao: string | null;
  nucleos: number;
  ramTotalGiB: number;
  /** limite do contêiner (cgroup), quando legível; é o que de fato vale em serverless */
  ramLimiteGiB: number | null;
  ramLivreGiB: number;
  heapUsadoMiB: number;
  discoTmpLivreGB: number | null;
  discoTmpTotalGB: number | null;
  atrasoLoopMs: number;
  medidoEm: number;
};
export type NoAparelho = { origem: "aparelho"; nucleos: number | null; ramGiB: number | null; usadoMB: number | null; cotaMB: number | null; gpu: string | null; benchMs: number | null; latenciaApiMs: number | null };

export type Resumo = {
  ramMedidaGiB: number;
  discoMedidoGB: number;
  atingeRam: boolean;
  /** sempre false enquanto não houver disco PERSISTENTE medido; o maior volume efêmero visto está em discoMedidoGB */
  atingeDisco: boolean;
  avisos: string[];
};

const r1 = (n: number) => Math.round(n * 10) / 10;

/** Soma o que cada nó MEDIU, mas separa o que é compartilhável (nenhum) e explica os limites. Pura. */
export function resumir(nos: { servidor: NoServidor | null; aparelho: NoAparelho | null }): Resumo {
  const s = nos.servidor;
  const a = nos.aparelho;
  const ramServ = s ? (s.ramLimiteGiB ?? s.ramTotalGiB) : 0;
  const ramAp = a?.ramGiB ?? 0;
  // disco: vale o MAIOR nó, e nenhum é persistente garantido (/tmp some; a cota do navegador pode ser apagada)
  const disco = Math.max(s?.discoTmpTotalGB ?? 0, a?.cotaMB ? a.cotaMB / 1000 : 0);
  const avisos: string[] = [
    "RAM de nós diferentes não é RAM compartilhada: um modelo não pode usar a soma. Vale o maior nó que roda a tarefa.",
    "Disco do servidor (/tmp) é efêmero e some entre execuções; a cota do navegador pode ser apagada pelo sistema.",
  ];
  if (s && s.ramLimiteGiB === null) avisos.push("Não consegui ler o limite do contêiner; a RAM do servidor mostrada é a do host e pode ser maior que a realmente permitida.");
  if (!s) avisos.push("O servidor não respondeu: sem medição do lado do servidor.");
  return { ramMedidaGiB: r1(Math.max(ramServ, ramAp)), discoMedidoGB: r1(disco), atingeRam: ramServ >= META.ramGiB || ramAp >= META.ramGiB, atingeDisco: false, avisos };
}

export type Linha = { nome: string; valor: string; origem: "medido" | "nao-medido" };

export function linhas(n: NoServidor | null, a: NoAparelho | null): Linha[] {
  const L: Linha[] = [];
  const m = (nome: string, valor: string) => L.push({ nome, valor, origem: "medido" });
  const x = (nome: string, motivo: string) => L.push({ nome, valor: motivo, origem: "nao-medido" });
  if (n) {
    m("Servidor: CPUs", `${n.nucleos} (${n.plataforma}, Node ${n.node}${n.regiao ? `, região ${n.regiao}` : ""})`);
    m("Servidor: RAM", `${n.ramLimiteGiB !== null ? `${n.ramLimiteGiB} GiB (limite do contêiner)` : `${n.ramTotalGiB} GiB (host)`}; livre agora ${n.ramLivreGiB} GiB; heap em uso ${n.heapUsadoMiB} MiB`);
    n.discoTmpTotalGB !== null ? m("Servidor: disco /tmp", `${n.discoTmpLivreGB} GB livres de ${n.discoTmpTotalGB} GB (efêmero)`) : x("Servidor: disco /tmp", "não legível");
    m("Servidor: atraso do laço de eventos", `${n.atrasoLoopMs} ms`);
  } else x("Servidor", "sem resposta");
  if (a) {
    a.nucleos !== null ? m("Aparelho: CPUs", String(a.nucleos)) : x("Aparelho: CPUs", "o navegador não informa");
    a.ramGiB !== null ? m("Aparelho: RAM (faixa do navegador)", `${a.ramGiB} GiB (valor informado pelo navegador, que o arredonda)`) : x("Aparelho: RAM", "o navegador não informa");
    a.cotaMB !== null ? m("Aparelho: armazenamento do site", `${a.usadoMB ?? 0} MB usados de ${a.cotaMB} MB de cota`) : x("Aparelho: armazenamento", "o navegador não informa");
    a.gpu ? m("Aparelho: GPU (WebGL)", a.gpu) : x("Aparelho: GPU", "WebGL indisponível");
    a.benchMs !== null && m("Aparelho: teste de CPU (5 milhões de somas)", `${a.benchMs} ms`);
    a.latenciaApiMs !== null ? m("Latência até o servidor", `${a.latenciaApiMs} ms`) : x("Latência até o servidor", "sem resposta");
  }
  x("VRAM de GPU dedicada para modelos grandes", "não provisionada: nenhum nó com GPU está conectado");
  x("Outros provedores gratuitos (Oracle, Cloudflare…)", "não conectados; só entram aqui depois de provisionados e medidos");
  return L;
}
