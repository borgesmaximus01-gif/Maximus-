/**
 * Catálogos de paridade. Três referências, uma regra: só se afirma o que se prova.
 *  - "homologada" exige código E teste citados (os arquivos são conferidos por tests/paridade.test.ts);
 *  - "parcial" exige código citado e a lacuna descrita;
 *  - "ausente", "autorizacao", "infra" e "inviavel" não citam código e descrevem o que falta (arquitetura, risco, critério de aceite).
 * ATENÇÃO sobre a fonte: as capacidades do OpenJarvis e do Claude abaixo vêm da lista do dono e do conhecimento geral; este catálogo
 * NÃO foi conferido linha a linha contra o código oficial do OpenJarvis nem contra a documentação vigente do Claude Code
 * (sem acesso a esses sites neste ambiente). Conferir é a próxima tarefa e deve revisar este arquivo.
 */
export type Situacao = "homologada" | "parcial" | "ausente" | "autorizacao" | "infra" | "inviavel";
export type Referencia = "openjarvis" | "claude" | "jarvis-alfred";

export type Capacidade = {
  id: string;
  ref: Referencia;
  nome: string;
  situacao: Situacao;
  codigo?: string[];
  teste?: string[];
  /** lacuna (parcial) ou o que seria preciso (demais): arquitetura, dependência, risco e critério de aceite */
  nota: string;
};

const C = (id: string, ref: Referencia, nome: string, situacao: Situacao, nota: string, codigo?: string[], teste?: string[]): Capacidade => ({ id, ref, nome, situacao, nota, codigo, teste });

export const CATALOGO: Capacidade[] = [
  /* OpenJarvis (lista do dono) */
  C("oj-modular", "openjarvis", "Arquitetura modular de inteligência", "parcial", "Camadas em src/lib/cognicao e ciclo; falta contrato de plugin único para trocar módulos.", ["src/lib/cognicao/tipos.ts", "src/lib/ciclo/orquestrador.ts"], ["tests/cognicao-camadas.test.ts"]),
  C("oj-motores", "openjarvis", "Motores de inferência intercambiáveis", "homologada", "Cadeia de modelos grátis com reservas e roteamento por competência medida.", ["src/lib/ciclo/inferencia.ts", "src/lib/cognicao/competencia.ts"], ["tests/cognicao-roteamento.test.ts"]),
  C("oj-agentes", "openjarvis", "Agentes especializados", "homologada", "53 agentes com contrato, fila e revisão (ver organizacao/).", ["src/lib/organizacao/contrato.ts"], ["tests/organizacao.test.ts"]),
  C("oj-ferramentas", "openjarvis", "Execução de ferramentas", "homologada", "Ferramentas com validação de chamada e tratamento do resultado como dado.", ["src/lib/agente/ferramentas.ts", "src/lib/cognicao/ferramentas.ts"], ["tests/chamada-ferramenta.test.ts"]),
  C("oj-memoria", "openjarvis", "Memória persistente", "parcial", "Diário por agente e memória neural local existem; faltam as modalidades episódica/semântica/procedural com origem e confiabilidade (seção 22).", ["src/lib/agente/diario.ts", "src/lib/neural/memoria.ts"], ["tests/neural-memoria.test.ts"]),
  C("oj-pesquisa", "openjarvis", "Pesquisa aprofundada", "parcial", "Busca web e leitura de página como ferramentas; falta laço de pesquisa com contradição entre fontes.", ["src/lib/agente/ferramentas.ts"], ["tests/web.test.ts"]),
  C("oj-docs", "openjarvis", "Recuperação de documentos", "parcial", "Biblioteca e recuperação textual; busca semântica só no corpus local.", ["src/lib/library.ts", "src/lib/docs.ts"], ["tests/docs.test.ts"]),
  C("oj-experiencia", "openjarvis", "Aprendizado baseado em experiências", "homologada", "Biblioteca de experiências de tarefas concluídas ou reprovadas.", ["src/lib/cognicao/experiencias.ts"], ["tests/cognicao-camadas.test.ts"]),
  C("oj-agenda", "openjarvis", "Monitoramento programado", "parcial", "Ciclo autônomo agendado por GitHub Actions; o app ainda não lê o log (fonte 'não conectada').", ["src/lib/ciclo/orquestrador.ts"], ["tests/ciclo.test.ts"]),
  C("oj-codigo", "openjarvis", "Assistência de programação", "parcial", "Análise de impacto de código; falta edição/teste/PR integrados no app.", ["src/lib/cognicao/codigo.ts", "src/lib/codigo.ts"], ["tests/codigo.test.ts"]),
  C("oj-local", "openjarvis", "Processamento local quando viável", "parcial", "LLM local no navegador (WebLLM) e motor local sem modelo; qualidade depende do aparelho.", ["src/lib/llmlocal.ts"], ["tests/llmlocal.test.ts"]),
  C("oj-longas", "openjarvis", "Operações prolongadas", "parcial", "Checkpoints e retomada conferida contra o log; limite de passos por execução.", ["src/lib/cognicao/checkpoint.ts", "src/lib/ciclo/continuidade.ts"], ["tests/ciclo.test.ts"]),
  C("oj-integracoes", "openjarvis", "Integrações externas", "autorizacao", "Camada de conectores só desenhada (docs/camada-de-conectores.md); cada serviço exige autorização do dono.", undefined, undefined),
  C("oj-telemetria", "openjarvis", "Telemetria e avaliação de eficiência", "parcial", "Métricas por agente e bateria de 120 cenários; sem painel no app.", ["src/lib/cognicao/metricas.ts"], ["tests/cognicao-bateria.test.ts"]),
  C("oj-recursos", "openjarvis", "Gerenciamento de recursos computacionais", "parcial", "Cotas por agente e por provedor no ciclo; sem medição de RAM/CPU reais.", ["src/lib/ciclo/tipos.ts"], ["tests/ciclo.test.ts"]),
  /* Claude / Claude Code (conhecimento geral) */
  C("cl-subagentes", "claude", "Subagentes", "homologada", "Delegação em equipe com escopo, sem ciclo e com consolidação.", ["src/lib/organizacao/execucao.ts"], ["tests/organizacao.test.ts"]),
  C("cl-skills", "claude", "Skills", "parcial", "Skills internas (plano, pesquisa, verificar…) por agente; sem importar skills externas.", ["src/lib/agente/skills.ts"], ["tests/agente.test.ts"]),
  C("cl-mcp", "claude", "MCP (cliente)", "parcial", "Camada de protocolo pronta e testada com transporte simulado: lista do dono, URL https pública, JSON-RPC, validação de argumentos, confirmação para o que não é somente leitura, resultado como dado. Rota /api/mcp (DNS fixado, sem IP privado, sem redirecionamento) e ferramenta mcp_chamar do agente (só leitura), com tela de cadastro. Falta uma chamada a um servidor MCP real.", ["src/lib/extensoes/mcp.ts"], ["tests/extensoes.test.ts"]),
  C("cl-hooks", "claude", "Hooks", "parcial", "Avaliação antes/depois (bloquear, confirmar, registrar) e armazenamento do dono, testados. Ligado ao laço do agente (bloquear/confirmar interrompem a execução; registrar anota o resultado) e com tela na aba Agente. Não exercitado com um modelo real.", ["src/lib/extensoes/ganchos.ts"], ["tests/extensoes.test.ts"]),
  C("cl-plugins", "claude", "Plugins", "parcial", "Só a porta de entrada: manifesto, licença, procedência GitHub, hash, permissões e instalação desligada, testados. Nenhum código de plugin é carregado ou executado; a tela só avalia e registra desligado.", ["src/lib/extensoes/plugins.ts"], ["tests/extensoes.test.ts"]),
  C("cl-arquivos", "claude", "Leitura e edição de arquivos", "autorizacao", "O app roda no navegador; arquivos do PC só pela ponte local, com permissão explícita.", ["ponte/maximus_ponte.py"], ["tests/test_ponte.py"]),
  C("cl-terminal", "claude", "Execução de terminal", "autorizacao", "Só pela ponte local e com autorização; não existe no servidor serverless."),
  C("cl-computer", "claude", "Uso do computador", "parcial", "Camada semântica de ação (intenção → elemento) e recuperação, avaliada em bateria; sem controle de tela real no app.", ["src/lib/cognicao/ferramentas.ts"], ["tests/cognicao-camadas.test.ts"]),
  C("cl-planejamento", "claude", "Planejamento de tarefas", "homologada", "Grafo de dependências com caminho crítico e recusa de ciclo.", ["src/lib/cognicao/plano.ts"], ["tests/cognicao-camadas.test.ts"]),
  C("cl-revisao", "claude", "Revisão independente", "homologada", "Honor/superior revisa e pode reprovar; sem modelo fica 'indisponível'.", ["src/lib/organizacao/revisao.ts"], ["tests/organizacao.test.ts"]),
  C("cl-continuidade", "claude", "Continuidade entre sessões", "parcial", "Ordens persistidas no aparelho (últimas 20) e log do ciclo; sem sincronização entre aparelhos.", ["src/lib/ordens.ts"], ["tests/ordens.test.ts"]),
  C("cl-projetos", "claude", "Projetos e ambientes de trabalho", "parcial", "Projetos com memória isolada e contexto só do ativo (testado, inclusive o não-vazamento entre projetos). Tela, seletor no topo e contexto do projeto ativo enviado ao chat e ao agente (como dado, não instrução). Faltam arquivos por projeto.", ["src/lib/extensoes/projetos.ts"], ["tests/extensoes.test.ts"]),
  C("cl-gerador3d", "claude", "Gerador de modelos 3D (TripoSR/TRELLIS) e Blender via MCP", "infra", "Adaptador TripoSR no nó Kaggle e rota /api/no3d implementados e testados com gerador simulado; NÃO executado numa GPU, e o GLB só é baixado (não aparece no palco). Blender via ponte não feito. Ver docs/geradores-3d.md.", ["kaggle/maximus_kaggle_node.py", "src/lib/geracao3d.ts", "src/app/api/no3d/route.ts"], ["tests/test_kaggle_node.py", "tests/geracao3d.test.ts"]),
  /* JARVIS e Alfred (ficção → requisito) */
  C("ja-persona", "jarvis-alfred", "Conduta de assistente (precisão, discrição, discordar com razão)", "parcial", "Persona no prompt do Max; sem avaliação comparativa de tom.", ["src/lib/max/persona.ts"], ["tests/organizacao.test.ts"]),
  C("ja-antecipacao", "jarvis-alfred", "Antecipar problemas", "parcial", "Proatividade só por instrução no prompt e métricas de agenda; falta motor de eventos seletivo (seção 30).", ["src/lib/max/persona.ts"]),
  C("ja-voz", "jarvis-alfred", "Voz bidirecional natural", "parcial", "Reconhecimento e síntese do navegador, mais voz neural aberta (Piper) com queda automática, desligada por padrão e NÃO verificada em aparelho; voz original estilo JARVIS não existe.", ["src/lib/fala.ts", "src/lib/vozes.ts", "src/lib/voz/neural.ts"], ["tests/voz.test.ts", "tests/voz-neural.test.ts"]),
  C("ja-simulacao", "jarvis-alfred", "Simulação científica e projeto 3D", "parcial", "Laboratórios 3D e Estúdio existem; rigor científico e qualidade AAA não verificados.", ["src/lib/studio.ts"], ["tests/studio.test.ts"]),
  C("ja-onisciencia", "jarvis-alfred", "Controle de qualquer sistema e inteligência superior em tudo", "inviavel", "Ficção sem equivalente técnico. Meta realista: superioridade mensurável em competências específicas, com testes reproduzíveis."),
];

export const resumo = () => {
  const por: Record<Situacao, number> = { homologada: 0, parcial: 0, ausente: 0, autorizacao: 0, infra: 0, inviavel: 0 };
  for (const c of CATALOGO) por[c.situacao]++;
  return por;
};
