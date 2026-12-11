import { maiuscula, reais } from "./texto";

/** Vendas: contas do funil, preços, pilha de valor, roteiro de conversa, respostas a objeções, retomada de contato e pipeline simples. */

/* ------------------------------------------------------------------ funil */
export type EntradaFunil = {
  meta: number; // receita desejada, em reais
  preco: number;
  taxa: number; // % retida pela plataforma e pelo meio de pagamento
  custoPorVenda: number; // entrega, comissão ou suporte, por venda
  conversaoPagina: number; // % dos visitantes que viram contato
  conversaoVenda: number; // % dos contatos que compram
  cpc: number; // custo por visita paga; 0 se o tráfego for orgânico
};

export type ResultadoFunil = { ok: boolean; erro?: string; vendas: number; contatos: number; visitantes: number; investimento: number; receita: number; lucroPorVenda: number; lucro: number; cac: number; roi: number | null; vendasParaEquilibrio: number };

const pos = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? n : 0);

export function calcularFunil(e: EntradaFunil): ResultadoFunil {
  const zero = { vendas: 0, contatos: 0, visitantes: 0, investimento: 0, receita: 0, lucroPorVenda: 0, lucro: 0, cac: 0, roi: null, vendasParaEquilibrio: 0 };
  const preco = pos(e.preco);
  const taxa = Math.min(100, Math.max(0, Number.isFinite(e.taxa) ? e.taxa : 0));
  const custo = Math.max(0, Number.isFinite(e.custoPorVenda) ? e.custoPorVenda : 0);
  const cp = Math.min(100, pos(e.conversaoPagina));
  const cv = Math.min(100, pos(e.conversaoVenda));
  if (!preco || !pos(e.meta)) return { ok: false, erro: "Informe o preço e a meta de receita.", ...zero };
  if (!cp || !cv) return { ok: false, erro: "Informe as duas taxas de conversão (use valores realistas: 1 a 5% costuma ser o ponto de partida).", ...zero };
  const lucroPorVenda = preco * (1 - taxa / 100) - custo;
  const vendas = Math.ceil(e.meta / preco);
  const contatos = Math.ceil(vendas / (cv / 100));
  const visitantes = Math.ceil(contatos / (cp / 100));
  const investimento = Math.round(visitantes * Math.max(0, Number.isFinite(e.cpc) ? e.cpc : 0) * 100) / 100;
  const receita = vendas * preco;
  const lucro = Math.round((vendas * lucroPorVenda - investimento) * 100) / 100;
  return {
    ok: true,
    vendas,
    contatos,
    visitantes,
    investimento,
    receita,
    lucroPorVenda: Math.round(lucroPorVenda * 100) / 100,
    lucro,
    cac: Math.round((investimento / vendas) * 100) / 100,
    roi: investimento > 0 ? Math.round(((vendas * lucroPorVenda - investimento) / investimento) * 1000) / 10 : null,
    vendasParaEquilibrio: lucroPorVenda > 0 ? Math.ceil(investimento / lucroPorVenda) : 0,
  };
}

/* ------------------------------------------------------------------ preço e oferta */
/** Preço "redondo de vitrine": termina em 7 (R$ 47, R$ 97, R$ 197) quando passa de 20; abaixo disso arredonda ao inteiro. */
export function precoDeVitrine(n: number): number {
  if (!(n > 0)) return 0;
  if (n < 20) return Math.max(1, Math.round(n));
  return Math.max(7, Math.round((n + 3) / 10) * 10 - 3);
}

export type Degrau = { nome: string; preco: number; inclui: string };

export function degraus(precoBase: number): Degrau[] {
  const b = pos(precoBase);
  if (!b) return [];
  return [
    { nome: "Essencial", preco: precoDeVitrine(b * 0.45), inclui: "O conteúdo principal, para quem quer começar sozinho." },
    { nome: "Completo", preco: precoDeVitrine(b), inclui: "Tudo do Essencial, mais exercícios, modelos e materiais de apoio." },
    { nome: "Acompanhado", preco: precoDeVitrine(b * 2.6), inclui: "Tudo do Completo, mais revisão do seu trabalho e encontros ao vivo (vagas limitadas pelo seu tempo real)." },
  ];
}

export type ItemValor = { nome: string; valor: number };
/** Soma o valor de referência dos itens. O valor de cada item precisa ser o que você cobraria por ele separado; não inflacione. */
export function pilhaDeValor(itens: readonly ItemValor[], preco: number) {
  const limpos = itens.filter((i) => i.nome.trim() && pos(i.valor));
  const total = limpos.reduce((s, i) => s + i.valor, 0);
  const economia = Math.max(0, total - preco);
  return { itens: limpos, total, economia, percentual: total > 0 && preco > 0 ? Math.round((economia / total) * 100) : 0 };
}

/* ------------------------------------------------------------------ conversa */
export function roteiroDeConversa(o: { produto: string; publico: string; nome: string }): { etapa: string; objetivo: string; fala: string }[] {
  const prod = o.produto.trim() || "o produto";
  const n = o.nome.trim() || "[nome]";
  return [
    { etapa: "Abertura", objetivo: "Ser lembrado e baixar a guarda.", fala: `Oi, ${n}! Aqui é [seu nome]. Vi que você se interessou por ${prod}. Posso te fazer duas perguntas rápidas para ver se faz sentido para você?` },
    { etapa: "Descoberta", objetivo: "Entender a situação antes de oferecer qualquer coisa.", fala: `O que você já tentou até aqui? O que mais te incomoda hoje? Se isso estivesse resolvido daqui a 3 meses, o que mudaria na sua rotina?` },
    { etapa: "Encaixe", objetivo: "Dizer com honestidade se o produto serve.", fala: `Pelo que você contou, ${prod} ajuda em [ponto 1] e [ponto 2]. Ele não resolve [limite real]. Faz sentido para o seu caso?` },
    { etapa: "Proposta", objetivo: "Apresentar o preço sem rodeios.", fala: `O investimento é [valor], com [forma de pagamento]. Você tem [prazo de reembolso] para testar. O que falta para você decidir?` },
    { etapa: "Fechamento", objetivo: "Facilitar o próximo passo.", fala: `Se quiser seguir, te mando o link agora e te acompanho no primeiro acesso. Prefere hoje ou quer pensar até [data]?` },
    { etapa: "Depois da compra", objetivo: "Garantir o primeiro resultado e pedir indicação com naturalidade.", fala: `Conseguiu acessar? Qual foi a primeira coisa que fez? Daqui a uma semana volto aqui para saber como está indo.` },
  ];
}

export function objecoes(prod: string): { objecao: string; resposta: string }[] {
  const p = prod.trim() || "o produto";
  return [
    { objecao: "Está caro.", resposta: `Entendo. Em vez de falar em barato ou caro, vale olhar o que você precisa resolver e quanto isso custa hoje. Se ${p} não for resolver o seu caso, não compre: é por isso que existe o reembolso.` },
    { objecao: "Vou pensar.", resposta: "Claro. Para eu te ajudar a decidir: o que ainda está em aberto, o preço, o conteúdo ou o momento? Se eu não souber responder, digo que não sei." },
    { objecao: "Não tenho tempo.", resposta: "Quanto tempo por semana você consegue? O formato foi feito em partes curtas. Se nem esse tempo existe agora, o melhor é esperar o momento certo, e eu aviso quando abrir de novo." },
    { objecao: "Já tentei outras coisas e não deu certo.", resposta: "Faz sentido desconfiar. O que não funcionou antes? Assim te mostro se aqui é diferente nesse ponto, ou te digo que não é." },
    { objecao: "Funciona mesmo?", resposta: "Não prometo resultado: depende do que você aplicar. Posso te mostrar o conteúdo, falar de quem já usou (com autorização) e oferecer o reembolso se não for para você." },
    { objecao: "Preciso falar com alguém antes.", resposta: "Faz bem. Posso te mandar um resumo de uma página para vocês olharem juntos? Combino de te procurar em [data]." },
    { objecao: "Não sei se sou capaz.", resposta: "O material começa do ponto em que você está. Se travar, tem [canal de suporte] e a garantia. Quer fazer a primeira aula e ver como se sente?" },
    { objecao: "Vi mais barato em outro lugar.", resposta: "Pode ser. Compare o que está incluso, o suporte e a garantia. Se o outro atende melhor o que você precisa, vá com ele; eu prefiro um cliente certo a um cliente arrependido." },
  ].map((o) => ({ ...o, resposta: maiuscula(o.resposta) }));
}

/** Mensagens de retomada: poucas, úteis, e que param quando a pessoa diz não. */
export function retomada(prod: string, nome: string): { quando: string; dias: number; mensagem: string }[] {
  const p = prod.trim() || "o produto";
  const n = nome.trim() || "[nome]";
  return [
    { dias: 1, quando: "1 dia depois", mensagem: `Oi, ${n}! Conseguiu ver o material sobre ${p}? Se tiver qualquer dúvida, é só me falar.` },
    { dias: 3, quando: "3 dias depois", mensagem: `${n}, lembrei de você: separei [conteúdo útil ou exemplo] que responde a dúvida que você citou. Quer que eu envie?` },
    { dias: 7, quando: "7 dias depois", mensagem: `Oi, ${n}. Sei que a rotina aperta. Ainda faz sentido para você ${p}? Se não for o momento, sem problema, me diga e eu paro de escrever.` },
    { dias: 14, quando: "14 dias depois", mensagem: `${n}, última mensagem por aqui: se mudar de ideia, o link continua [link]. Obrigado pela conversa!` },
  ];
}

/* ------------------------------------------------------------------ pipeline */
export const ETAPAS = ["novo", "contato", "proposta", "fechado", "perdido"] as const;
export type Etapa = (typeof ETAPAS)[number];
export const NOME_ETAPA: Record<Etapa, string> = { novo: "Novo", contato: "Em conversa", proposta: "Com proposta", fechado: "Fechado", perdido: "Perdido" };
/** Chance usada na previsão. São valores de partida; ajuste com o seu histórico. */
export const CHANCE: Record<Etapa, number> = { novo: 0.05, contato: 0.15, proposta: 0.4, fechado: 1, perdido: 0 };

export type Lead = { id: string; nome: string; contato: string; etapa: Etapa; valor: number; proximo: string; nota: string };

export function resumoPipeline(leads: readonly Lead[]) {
  const porEtapa = Object.fromEntries(ETAPAS.map((e) => [e, { n: 0, valor: 0 }])) as Record<Etapa, { n: number; valor: number }>;
  for (const l of leads) {
    porEtapa[l.etapa].n += 1;
    porEtapa[l.etapa].valor += pos(l.valor);
  }
  const previsao = Math.round(ETAPAS.reduce((s, e) => s + (e === "fechado" ? 0 : porEtapa[e].valor * CHANCE[e]), 0) * 100) / 100;
  const decididos = porEtapa.fechado.n + porEtapa.perdido.n;
  return { porEtapa, previsao, ganho: porEtapa.fechado.valor, taxaFechamento: decididos ? Math.round((porEtapa.fechado.n / decididos) * 100) : null };
}

/** Leads abertos com retorno marcado para hoje ou antes, o mais atrasado primeiro; depois os sem data. */
export function paraRetomar(leads: readonly Lead[], hoje: string): Lead[] {
  const abertos = leads.filter((l) => l.etapa !== "fechado" && l.etapa !== "perdido");
  const vencidos = abertos.filter((l) => l.proximo && l.proximo <= hoje).sort((a, b) => a.proximo.localeCompare(b.proximo));
  const semData = abertos.filter((l) => !l.proximo);
  return [...vencidos, ...semData];
}

export const resumoFunilTexto = (r: ResultadoFunil) =>
  r.ok
    ? `Para chegar a ${reais(r.receita)}: ${r.vendas} vendas, ${r.contatos} contatos e ${r.visitantes} visitantes. Investimento ${reais(r.investimento)}; lucro ${reais(r.lucro)}.`
    : (r.erro ?? "");
