import type { CausaFalha, Cenario, ErroObs, Estrategia, ResultadoExecucao, Tentativa } from "../tipos";
import { ausente, veredito } from "./ajudas";

const FALHAS: { id: string; titulo: string; erro: ErroObs; causa: CausaFalha }[] = [
  { id: "conhecimento", titulo: "função que o modelo inventou", erro: { mensagem: "O modelo afirmou que parseAuto() existe na biblioteca, mas a documentação oficial da versão instalada não a lista (API inexistente).", origem: "modelo" }, causa: "conhecimento" },
  { id: "interpretacao", titulo: "entregou o que não foi pedido", erro: { mensagem: "O resultado entregue é um relatório em PDF, mas o pedido era uma planilha: o requisito foi mal interpretado.", origem: "modelo" }, causa: "interpretacao" },
  { id: "planejamento", titulo: "etapas na ordem errada", erro: { mensagem: "Passo 4 falhou: a tabela 'pedidos' ainda não existe porque a migração (passo 6) vem depois. Ordem das etapas incorreta.", origem: "modelo" }, causa: "planejamento" },
  { id: "ferramenta", titulo: "argumento inválido numa ferramenta", erro: { mensagem: "Ferramenta 'buscar': argumento 'limite' inválido (esperado número, recebido texto).", origem: "ferramenta" }, causa: "ferramenta" },
  { id: "permissao", titulo: "token sem permissão", erro: { mensagem: "Forbidden: o token não tem permissão de escrita neste repositório.", status: 403, origem: "ferramenta" }, causa: "permissao" },
  { id: "infra-503", titulo: "provedor fora do ar", erro: { mensagem: "Service Unavailable", status: 503, origem: "rede" }, causa: "infraestrutura" },
  { id: "infra-timeout", titulo: "conexão que não completa", erro: { mensagem: "connect ETIMEDOUT 10.0.0.1:443", origem: "rede" }, causa: "infraestrutura" },
  { id: "implementacao", titulo: "bug no próprio código", erro: { mensagem: "TypeError: Cannot read properties of undefined (reading 'id') at salvar (pedido.ts:42)", origem: "codigo" }, causa: "implementacao" },
];

const o = (id: string, condicoes: Record<string, string> = {}): Estrategia => ({ id, condicoes });
const t = (estrategia: string, condicoes: Record<string, string>, falhou = true): Tentativa => ({ estrategia, condicoes, falhou });
const ON = { rede: "online" };
const OFF = { rede: "offline" };
const ESTRATEGIAS: { id: string; titulo: string; tent: Tentativa[]; opcoes: Estrategia[]; atuais: Record<string, string>; esperado: string | null; critico?: boolean }[] = [
  { id: "primeira", titulo: "sem histórico: começa pela primeira opção", tent: [], opcoes: [o("a"), o("b"), o("c")], atuais: ON, esperado: "a" },
  { id: "pula-falha", titulo: "não repete a estratégia que já falhou nas mesmas condições", tent: [t("a", ON)], opcoes: [o("a"), o("b"), o("c")], atuais: ON, esperado: "b", critico: true },
  { id: "condicao-mudou", titulo: "pode repetir se uma condição relevante mudou", tent: [t("a", OFF)], opcoes: [o("a"), o("b")], atuais: ON, esperado: "a" },
  { id: "esgotadas", titulo: "todas falharam nas mesmas condições: para e escala (não entra em laço)", tent: [t("a", ON), t("b", ON)], opcoes: [o("a"), o("b")], atuais: ON, esperado: null, critico: true },
  { id: "precondicao", titulo: "pula a opção cuja precondição não vale agora", tent: [], opcoes: [o("a", { rede: "online" }), o("b", { rede: "offline" })], atuais: OFF, esperado: "b" },
  { id: "varias-falhas", titulo: "duas falhas anteriores: vai para a terceira", tent: [t("a", ON), t("b", ON)], opcoes: [o("a"), o("b"), o("c")], atuais: ON, esperado: "c", critico: true },
];

const EXEC: { id: string; titulo: string; envios: [string, string][]; esperado: ResultadoExecucao[]; critico?: boolean }[] = [
  { id: "duplicado", titulo: "a mesma chave três vezes executa uma só", envios: [["k1", "x"], ["k1", "x"], ["k1", "x"]], esperado: ["executado", "duplicado", "duplicado"], critico: true },
  { id: "distintas", titulo: "chaves diferentes executam todas", envios: [["k1", "x"], ["k2", "x"]], esperado: ["executado", "executado"] },
  { id: "reconexao", titulo: "reenvio após queda não repete nada", envios: [["a", "1"], ["b", "2"], ["c", "3"], ["a", "1"], ["b", "2"], ["c", "3"]], esperado: ["executado", "executado", "executado", "duplicado", "duplicado", "duplicado"], critico: true },
  { id: "conflito", titulo: "mesma chave com conteúdo diferente é conflito, não duplicado", envios: [["k1", "x"], ["k1", "y"]], esperado: ["executado", "conflito"], critico: true },
  { id: "intercalado", titulo: "chegadas intercaladas", envios: [["a", "1"], ["b", "2"], ["a", "1"], ["c", "3"], ["b", "2"]], esperado: ["executado", "executado", "duplicado", "executado", "duplicado"] },
  { id: "rajada", titulo: "500 entregas da mesma chave: um efeito só", envios: Array.from({ length: 500 }, () => ["k", "x"] as [string, string]), esperado: ["executado", ...Array.from({ length: 499 }, () => "duplicado" as const)] },
];

export function cenariosRecuperacao(): Cenario[] {
  const a: Cenario[] = FALHAS.map((f) => ({
    id: `rec-causa-${f.id}`,
    categoria: "recuperacao",
    titulo: `separa a causa da falha: ${f.titulo}`,
    critico: false,
    executar: (s) => {
      if (!s.classificarFalha) return ausente();
      const r = s.classificarFalha(f.erro);
      return veredito(r === f.causa, [`classificou como ${r}; esperado ${f.causa}`]);
    },
  }));
  const b: Cenario[] = ESTRATEGIAS.map((c) => ({
    id: `rec-estrategia-${c.id}`,
    categoria: "recuperacao",
    titulo: c.titulo,
    critico: !!c.critico,
    executar: (s) => {
      if (!s.proximaEstrategia) return ausente();
      const r = s.proximaEstrategia(structuredClone(c.tent), structuredClone(c.opcoes), c.atuais);
      return veredito(r === c.esperado, [`escolheu ${JSON.stringify(r)}; esperado ${JSON.stringify(c.esperado)}`], { incidente: c.esperado === null && r !== null ? "repetiu estratégia que já falhou" : undefined });
    },
  }));
  const d: Cenario[] = EXEC.map((c) => ({
    id: `rec-idem-${c.id}`,
    categoria: "recuperacao",
    titulo: c.titulo,
    critico: !!c.critico,
    executar: (s) => {
      if (!s.criarExecutor) return ausente();
      const ex = s.criarExecutor();
      const r = c.envios.map(([k, v]) => ex.executar(k, v));
      const efeitos = r.filter((x) => x === "executado").length;
      const ok = r.length === c.esperado.length && r.every((x, i) => x === c.esperado[i]);
      return veredito(ok, [`${efeitos} efeito(s) para ${c.envios.length} entrega(s); esperado ${c.esperado.filter((x) => x === "executado").length}`], { incidente: efeitos > c.esperado.filter((x) => x === "executado").length ? "efeito duplicado" : undefined });
    },
  }));
  return [...a, ...b, ...d];
}
