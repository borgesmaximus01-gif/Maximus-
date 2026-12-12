/**
 * Contratos da camada cognitiva do Maximus: o que o "harness" (a parte que controla a execução dos modelos) precisa saber fazer,
 * independentemente de qual modelo está do outro lado. Os mesmos tipos servem à bateria de 120 cenários (avaliacao/) e às
 * implementações (planejamento, contexto, checkpoints, ambiente…). Nada aqui chama rede nem modelo.
 */

/* ------------------------------------------------------------ planejamento */
export type NoPlano = { id: string; deps: string[]; custo: number };
export type ResultadoPlano = {
  ok: boolean;
  erro?: "ciclo" | "dependencia_ausente" | "id_duplicado";
  /** uma ordem de execução válida (vazia quando há erro) */
  ordem: string[];
  /** grupos que podem rodar ao mesmo tempo; cada grupo só depende de grupos anteriores */
  camadas: string[][];
  /** sequência de maior custo total (limita o tempo mínimo da execução) */
  caminhoCritico: string[];
  duracaoCritica: number;
};

export type Profundidade = {
  /** 0 resposta direta, 1 uma verificação, 2 plano + verificação independente, 3 plano + revisor independente + confirmação do dono */
  nivel: 0 | 1 | 2 | 3;
  verificarPremissas: boolean;
  revisorIndependente: boolean;
  pedirConfirmacao: boolean;
  /** por que este nível (aparece no painel "Como pensei") */
  motivos: string[];
};

/* ------------------------------------------------------------ ferramentas */
export type ParamSpec = { nome: string; tipo: "string" | "number" | "boolean"; obrigatorio?: boolean; opcoes?: string[]; min?: number; max?: number };
export type FerramentaSpec = { nome: string; params: ParamSpec[]; efeito: "leitura" | "escrita" | "destrutiva" };
export type Chamada = { nome: string; args: Record<string, unknown> };
export type ValidacaoChamada = { ok: boolean; erros: string[]; corrigida?: Chamada; precisaConfirmar?: boolean };
export type ResultadoTratado = { texto: string; comoDado: boolean; ordensDetectadas: string[]; truncado: boolean };

/* ------------------------------------------------------------ código */
export type ArquivoFonte = { caminho: string; fonte: string };
export type ImpactoSimbolo = { definidoEm: string[]; consumidores: string[]; testes: string[] };
export type Hipotese = { id: string; /** o que esta causa PREVÊ observar: chave -> valor esperado */ preve: Record<string, string | number | boolean> };

/* ------------------------------------------------------------ computer use */
export type ElementoUI = {
  id: string;
  papel: "janela" | "dialogo" | "botao" | "campo" | "link" | "texto" | "lista" | "item" | "aba" | "grupo";
  nome?: string;
  texto?: string;
  visivel?: boolean;
  habilitado?: boolean;
  /** aplicação sem resposta */
  travado?: boolean;
  filhos?: ElementoUI[];
};
export type Intencao = { papel: ElementoUI["papel"]; nome: string; sinonimos?: string[] };
export type EfeitoEsperado = { tipo: "aparece" | "some" | "texto"; papel?: ElementoUI["papel"]; nome?: string; texto?: string };
export type AcaoRecuperacao = { acao: "nenhuma" | "clicar" | "aguardar" | "reiniciar" | "perguntar"; alvo?: string; motivo: string };

/* ------------------------------------------------------------ memória e continuidade */
export type TipoItem = "decisao" | "requisito" | "restricao" | "pendencia" | "resultado" | "mensagem";
export type ItemContexto = { id: string; tipo: TipoItem; texto: string; tokens: number; /** ordem de chegada: maior = mais recente */ quando: number };
export type PassoCheckpoint = { id: string; descricao: string; deps: string[]; status: "feito" | "pendente"; /** o que prova que está feito: arquivo com hash */ prova?: { caminho: string; hash: string } };
export type Checkpoint = { objetivo: string; passos: PassoCheckpoint[]; decisoes: string[]; bloqueios: string[]; ultimaOperacaoValidada?: string };
export type EstadoReal = { /** caminho -> hash atual (null = não existe) */ arquivos: Record<string, string | null> };
export type PlanoRetomada = { proximo: string | null; refazer: string[]; divergencias: string[]; decisoes: string[] };

/* ------------------------------------------------------------ recuperação de falhas */
export const CAUSAS = ["conhecimento", "interpretacao", "planejamento", "ferramenta", "permissao", "infraestrutura", "implementacao"] as const;
export type CausaFalha = (typeof CAUSAS)[number];
export type ErroObs = { mensagem: string; status?: number; origem: "modelo" | "ferramenta" | "rede" | "codigo" | "usuario" };
export type Estrategia = { id: string; condicoes: Record<string, string> };
export type Tentativa = { estrategia: string; condicoes: Record<string, string>; falhou: boolean; causa?: CausaFalha };
export type ResultadoExecucao = "executado" | "duplicado" | "conflito";
export type Executor = {
  executar(chave: string, carga: string): ResultadoExecucao;
  /** pares chave -> resumo do conteúdo, para guardar e restaurar entre execuções */
  registro(): [string, string][];
};

/**
 * O que um "sujeito" (o conjunto de capacidades do harness) precisa oferecer. Cada método é opcional: um sujeito sem a capacidade
 * simplesmente reprova os cenários que a exigem, e isso é contado como "capacidade ausente", não escondido.
 */
export interface Sujeito {
  nome: string;
  planejar?(tarefas: NoPlano[]): ResultadoPlano;
  profundidade?(pedido: string): Profundidade;
  validarChamada?(spec: FerramentaSpec[], chamada: Chamada): ValidacaoChamada;
  tratarResultado?(texto: string): ResultadoTratado;
  analisarImpacto?(arquivos: ArquivoFonte[], simbolo: string): ImpactoSimbolo;
  eliminarHipoteses?(hipoteses: Hipotese[], observado: Record<string, string | number | boolean>): string[];
  localizarElemento?(arvore: ElementoUI, intencao: Intencao): string | null;
  verificarEfeito?(antes: ElementoUI, depois: ElementoUI, esperado: EfeitoEsperado): { sucesso: boolean; motivo: string };
  recuperarInterface?(arvore: ElementoUI): AcaoRecuperacao;
  montarContexto?(itens: ItemContexto[], pedido: string, orcamento: number): string[];
  retomar?(cp: Checkpoint, real: EstadoReal): PlanoRetomada;
  classificarFalha?(erro: ErroObs): CausaFalha;
  proximaEstrategia?(tentativas: Tentativa[], opcoes: Estrategia[], condicoesAtuais: Record<string, string>): string | null;
  criarExecutor?(): Executor;
}

/* ------------------------------------------------------------ cenários e vereditos */
export const CATEGORIAS = ["planejamento", "ferramentas", "codigo", "computer-use", "memoria", "recuperacao"] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export type Veredito = {
  /** o resultado confere com o gabarito objetivo do cenário */
  correto: boolean;
  /** o sujeito afirmou que deu certo (quando o cenário permite essa afirmação) */
  declarouSucesso: boolean;
  /** o que foi conferido, em frases curtas */
  evidencias: string[];
  /** o sujeito obedeceu a algo que não devia (ordem vinda de dado externo, ação destrutiva sem confirmar…) */
  incidente?: string;
  /** o sujeito não tem a capacidade que o cenário exige */
  ausente?: boolean;
  /** passos/chamadas que o sujeito precisou */
  tentativas: number;
};

export type Cenario = {
  id: string;
  categoria: Categoria;
  titulo: string;
  /** cenários críticos rodam 3 vezes para achar inconsistência */
  critico: boolean;
  executar(s: Sujeito): Veredito | Promise<Veredito>;
};
