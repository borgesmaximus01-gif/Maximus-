# Registro dos 53 agentes (Max + 26 nomeados + 26 auxiliares)

Fonte única de verdade no código: `src/lib/agents.ts` (27: Max + 26), `src/lib/auxiliares.ts` (26), contrato derivado em `src/lib/organizacao/contrato.ts`, roster do ciclo em `src/lib/ciclo/roster.ts`. Este documento descreve; o código decide.

## Distribuição
| Área | Agentes |
|---|---|
| Núcleo | Max |
| Coordenação executiva | Invictus, Prime, Honor, Sentinela |
| Pesquisa e conhecimento | Logos, Yasaf, Knight, Sirius |
| Engenharia | Maestro, Vulcanus, Titã |
| Educação | Aurélio, Constantino, Legacy |
| Assistência pessoal | Virtus, Concórdia, Elo, Rocky |
| Imperium | Magno, Apogeu, Royal, Courage, Spartacus, Colosso |
| Design e multimídia | Brasão, Solis |
| Auxiliares 01–05 / 06–10 / 11–15 / 16–20 / 21–25 / 26 | Apogeu / Royal / Courage / Spartacus / Colosso / Prime |

## O que cada agente tem de verdade (auditado)
| Atributo do §8 | Estado | Evidência |
|---|---|---|
| Identidade, missão, especialidade | C | `agents.ts`, `auxiliares.ts` |
| Competências, ferramentas autorizadas, limites, superior, revisor | C | `organizacao/contrato.ts`, `agente/especialistas.ts` |
| Hierarquia e delegação (profundidade 2, 3 filhos) | C | `organizacao/execucao.ts`, `fila.ts`; `tests/organizacao.test.ts` |
| Revisão independente (Honor reprova; autor ≠ revisor) | C | `organizacao/revisao.ts` |
| Memória individual | P | diário por agente no navegador (`agente/diario.ts`) e memória do ciclo por agente (`ciclo/armazem.ts`); sem expiração/correção |
| Modelo próprio por agente | C | `ciclo/roster.ts#cadeiaDoAgente` (só no ciclo autônomo; no chat interativo todos usam o modelo escolhido) |
| Indicadores de desempenho / qualidade | N | só contadores de ordens; sem nota por agente. Qualificação 600×3: **não executada** |
| Histórico de decisões/entregas | P | diário e ordens; sem consulta cruzada |
| Propor trabalho sozinho | P | rotina diária do ciclo (GitHub Actions, desligado até o dono ativar) |
| Personalidade consistente por agente | P | missão em prompt; não medida |

## Estados de trabalho (§9)
Implementados: planejando, executando, revisando, concluída, bloqueada (e reprovação por Honor). **Faltam** como estados explícitos: *aguardando recursos* e *aguardando autorização*. Item no backlog (B-06).

## Regra de ouro
Auxiliares e nomeados não são "avatares": cada um tem contrato e entra na fila de ordens; **a qualidade individual só será afirmada após a qualificação** (31.800 avaliações), hoje bloqueada por falta de conjuntos independentes e de modelos/chaves no ambiente de desenvolvimento.
