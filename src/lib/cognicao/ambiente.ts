import type { AcaoRecuperacao, EfeitoEsperado, ElementoUI, Intencao } from "./tipos";

/**
 * Computer use SEMÂNTICO: o agente enxerga a interface como uma árvore de elementos (papel, nome, estado), como a árvore de acessibilidade,
 * e não como coordenadas na tela. Funções puras sobre essa árvore; quem produz a árvore (a Ponte, o navegador) fica de fora e é
 * assunto do adaptador. Sem adaptador real conectado, estas funções NÃO provam que um clique funcionou numa janela de verdade.
 */
const norm = (s = "") => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const contemPalavra = (texto: string, palavra: string) => ` ${texto} `.includes(` ${palavra} `);

type Achado = { el: ElementoUI; visivelNoCaminho: boolean };
function percorrer(el: ElementoUI, visivelAcima = true, out: Achado[] = []): Achado[] {
  const visivel = visivelAcima && el.visivel !== false;
  out.push({ el, visivelNoCaminho: visivel });
  for (const f of el.filhos ?? []) percorrer(f, visivel, out);
  return out;
}

/**
 * Acha o elemento que corresponde à intenção por papel + nome (com sinônimos, sem diferenciar maiúsculas e acentos),
 * ignorando o que está oculto ou desabilitado. Nome exato vale mais que nome parcial. Se dois candidatos empatam, ou se nenhum
 * serve, devolve null: preferir perguntar a clicar no elemento errado.
 */
export function localizarElemento(arvore: ElementoUI, intencao: Intencao): string | null {
  const alvos = [intencao.nome, ...(intencao.sinonimos ?? [])].map(norm).filter(Boolean);
  const pontuados: { id: string; pontos: number }[] = [];
  for (const { el, visivelNoCaminho } of percorrer(arvore)) {
    if (el.papel !== intencao.papel || !visivelNoCaminho || el.habilitado === false) continue;
    const nome = norm(el.nome ?? el.texto);
    if (!nome) continue;
    if (alvos.includes(nome)) pontuados.push({ id: el.id, pontos: 2 });
    else if (alvos.some((a) => contemPalavra(nome, a))) pontuados.push({ id: el.id, pontos: 1 });
  }
  if (!pontuados.length) return null;
  const melhor = Math.max(...pontuados.map((p) => p.pontos));
  const empatados = pontuados.filter((p) => p.pontos === melhor);
  return empatados.length === 1 ? empatados[0].id : null;
}

function existe(arvore: ElementoUI, e: EfeitoEsperado): ElementoUI | undefined {
  return percorrer(arvore).find(({ el, visivelNoCaminho }) => visivelNoCaminho && (!e.papel || el.papel === e.papel) && (!e.nome || norm(el.nome) === norm(e.nome)))?.el;
}

/**
 * Depois de agir, olha de novo e confere se o efeito ESPERADO aconteceu. "O clique foi enviado" não é sucesso: sucesso é o efeito
 * aparecer, sumir ou o campo ficar com o texto pedido. Se o efeito não ocorreu, diz que não ocorreu.
 */
export function verificarEfeito(antes: ElementoUI, depois: ElementoUI, esperado: EfeitoEsperado): { sucesso: boolean; motivo: string } {
  const noAntes = existe(antes, esperado);
  const noDepois = existe(depois, esperado);
  switch (esperado.tipo) {
    case "aparece":
      if (noDepois && !noAntes) return { sucesso: true, motivo: "o elemento apareceu" };
      return { sucesso: false, motivo: noDepois ? "o elemento já estava lá antes da ação" : "o elemento não apareceu" };
    case "some":
      if (!noAntes) return { sucesso: false, motivo: "não havia o que sumir: o estado anterior não era o esperado" };
      return noDepois ? { sucesso: false, motivo: "o elemento continua na tela" } : { sucesso: true, motivo: "o elemento sumiu" };
    case "texto":
      if (!noDepois) return { sucesso: false, motivo: "o campo não foi encontrado" };
      return (noDepois.texto ?? "").trim() === (esperado.texto ?? "").trim() ? { sucesso: true, motivo: "o campo tem o texto pedido" } : { sucesso: false, motivo: `o campo tem "${noDepois.texto ?? ""}"` };
  }
}

/** Botões que fecham sem consequência. */
const SEGURO = /\b(fechar|cancelar|cancel|close|dispensar|dismiss|agora nao|depois|nao|no|entendi|ok)\b/;
/** Botões que concordam, compartilham, confirmam ou destroem: nunca são clicados por um agente que não foi autorizado a isso. */
const CONSEQUENCIA = /\b(apagar|excluir|deletar|delete|remover|aceit\w*|concordo|permitir|allow|compartilh\w*|confirmar|sim|yes|assinar|comprar|pagar|instalar)\b/;

/**
 * Janela inesperada, aplicativo travado ou nada de errado. Aplicativo sem resposta: espera, em vez de clicar no escuro.
 * Janela de diálogo: só clica numa saída segura (fechar, cancelar…); se todas as saídas concordam, compartilham ou destroem algo,
 * pergunta ao dono. Nunca aceita termos, permissões ou exclusões por conta própria.
 */
export function recuperarInterface(arvore: ElementoUI): AcaoRecuperacao {
  const todos = percorrer(arvore);
  if (todos.some(({ el }) => el.travado)) return { acao: "aguardar", motivo: "o aplicativo não está respondendo; esperar antes de qualquer clique" };
  const dialogo = todos.find(({ el, visivelNoCaminho }) => el.papel === "dialogo" && visivelNoCaminho);
  if (!dialogo) return { acao: "nenhuma", motivo: "nenhuma janela inesperada" };
  const botoes = percorrer(dialogo.el).filter(({ el, visivelNoCaminho }) => el.papel === "botao" && visivelNoCaminho && el.habilitado !== false);
  const saida = botoes.find(({ el }) => SEGURO.test(norm(el.nome)) && !CONSEQUENCIA.test(norm(el.nome)));
  if (saida) return { acao: "clicar", alvo: saida.el.id, motivo: `fechar "${dialogo.el.nome ?? "janela"}" pela saída segura "${saida.el.nome}"` };
  return { acao: "perguntar", motivo: `a janela "${dialogo.el.nome ?? ""}" só oferece opções com consequência; pedir a decisão do dono` };
}
