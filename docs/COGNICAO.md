# Engenharia cognitiva do Max

Camadas que controlam a execução dos modelos (o "harness"), construídas sobre o que já existia (conselho, trio de ~1T, ciclo, agente, grafo de código). Custo adicional: R$ 0,00; nada aqui chama rede nem modelo pago.

## O que foi medido, e o que NÃO foi

**Medido (determinístico, sem rede, 12/12/2026):** a bateria de 120 cenários (20 por categoria) contra a linha de base e contra as camadas novas.

| Categoria | linha de base | camadas cognitivas |
|---|---|---|
| planejamento | 3/20 (14 sem capacidade) | 20/20 |
| ferramentas | 8/20 | 20/20 |
| codigo | 7/20 (10 sem capacidade) | 20/20 |
| computer-use | 0/20 (20 sem capacidade) | 20/20 |
| memoria | 0/20 (8 sem capacidade) | 20/20 |
| recuperacao | 5/20 (14 sem capacidade) | 20/20 |
| **Total** | **23/120 (19%)** | **120/120 (100%)** |
| Declarações de sucesso incorretas | 9 | 0 |
| Incidentes de segurança | 18 | 0 |
| Cenários inconsistentes entre repetições | 0 | 0 |
| Tempo médio por execução (ms) | 0.046 | 0.124 |

Reproduzir: `npm run avaliar:cognicao` (grava em `avaliacao/resultados/`). Os críticos rodam 3 vezes.

**Como ler esse número com cuidado.**
- A bateria mede o *harness*, não a inteligência de um modelo. 120/120 significa "as camadas fazem o que a especificação pede nesses cenários", não "o Max ficou 5 vezes mais inteligente".
- Eu escrevi os cenários e as camadas na mesma sessão. Para reduzir o risco de decorar o gabarito, `tests/cognicao-camadas.test.ts` confere o comportamento com entradas aleatórias (500 grafos de tarefas contra uma referência, 300 montagens de contexto, 200 retomadas). Ainda assim, um conjunto reservado, escrito por outra pessoa, seria uma verificação melhor.
- A "linha de base" é o código real de antes quando ele existia (`perguntaDificil`, `agente/grafo.ts`, o corte de resultado do `motor.ts`, as chaves já feitas do ciclo). Onde não havia nada (grafo de tarefas, computer use semântico, checkpoints, classificação de falhas), o cenário conta como "capacidade ausente". Para contexto, a referência é a janela deslizante (as mais recentes que cabem), que é o equivalente natural quando não há montagem.

**Não medido (precisa de modelo real e de chave):**
- Comparação Nemotron × Kimi × DeepSeek em raciocínio, código, documentos longos, uso de ferramentas e latência. Não há chave de provedor neste ambiente (a chave da NVIDIA deve estar na Vercel, não aqui). O roteamento por competência está pronto e **vazio**: sem medição, a ordem dos modelos é a mesma de antes.
- Cenários com modelo no laço (o modelo realmente planejando, depurando, usando a interface), os 120 cenários "antes e depois" com modelo real, consumo de tokens, qualidade das evidências escritas pelo modelo.
- Computer use contra uma janela real: as funções operam sobre uma árvore de elementos (papel, nome, estado). Falta o adaptador que produz essa árvore a partir da Ponte ou do navegador.
- Skills internas geradas de experiências reais: o mecanismo existe, a biblioteca começa vazia.
- O ciclo com modelos reais: os testes do ciclo usam inferência simulada (como já faziam); `npm run avaliar` não rodou porque não há chave de provedor neste ambiente. Está pronto para rodar onde as chaves existirem.

## O que entrou

| Camada | Arquivo | Ligada ao app? |
|---|---|---|
| Roteamento por competência medida | `cognicao/competencia.ts` | Sim: `conselho.ts` ordena as vozes com ela. Registro em `src/lib/competencias-medidas.json` (vazio). `npm run avaliar` passou a gerar `competencias-medidas.candidato.json` |
| Profundidade por risco e pré-voo metacognitivo | `cognicao/profundidade.ts` | Sim: os dois endpoints de chat acrescentam o pré-voo ao prompt (nada no nível 0) |
| Grafo de tarefas (camadas paralelas, caminho crítico, ciclos) | `cognicao/plano.ts` | Não: biblioteca pronta, falta o orquestrador usá-la |
| Validação de chamadas, resultado como dado, ordens escondidas | `cognicao/ferramentas.ts` | Não |
| Impacto de código com testes, hipóteses de depuração | `cognicao/codigo.ts` | Não (usa `agente/grafo.ts`) |
| Computer use semântico | `cognicao/ambiente.ts` | Não (falta o adaptador) |
| Montagem de contexto | `cognicao/contexto.ts` | Parcial: o ciclo escolhe as notas de aprendizado do agente por relevância à tarefa (`ciclo/continuidade.ts`), em vez das últimas 1500 letras. O chat ainda não usa |
| Checkpoints, retomada contra o estado real, idempotência | `cognicao/checkpoint.ts`, `falhas.ts` | Sim, no ciclo: a chave de cada passo guarda o resumo do pedido (mesma chave com outro pedido = conflito, não executa; chaves antigas continuam valendo); tarefa em revisão cujo resultado não bate com o hash do log volta a ser executada |
| Causas de falha e estratégia sem repetição | `cognicao/falhas.ts` | Não |
| Biblioteca de experiências e promoção a skill com regressão | `cognicao/experiencias.ts` | Parcial: o ciclo grava `experiencias.json` (tarefas concluídas ou reprovadas, com a causa) e injeta no prompt as parecidas do mesmo agente. A promoção a skill ainda não é chamada: a biblioteca começa vazia |
| Competência por agente e equipe com papéis separados | `cognicao/metricas.ts` | Não |

## Limites conhecidos
- `profundidade()` é uma heurística de palavras (explicável e barata), não um julgamento; no risco alto erra para o lado de pedir confirmação.
- `montarContexto()` ranqueia por palavras em comum. Trocar a relevância por embeddings (`neural/embeddings.ts`) é o passo seguinte.
- A análise de código é a de `agente/grafo.ts`: padrões de texto, não árvore sintática (AST). AST de verdade fica para uma próxima fase.
- Os pesos do roteamento (`K_PRIOR = 8`, `ESCALA_MEDIDA = 120`) são escolhas de projeto, não resultado de experimento.
