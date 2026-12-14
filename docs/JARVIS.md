# Funcionalidades Jarvis no Maximus: auditoria e status

OpenJarvis (open-jarvis/OpenJarvis): licença **Apache-2.0**; stack Python 3.11 + Rust + Tauri. Não roda no Next.js/Vercel, então **nenhum código foi importado**: as ideias (camadas de memória, traces, agentes agendados, Deep Research) são reescritas na arquitetura do Maximus. Custo adicional: R$ 0,00.

## Auditoria (o que já existia em 14/12/2026)
| Área | Já existia | Lacuna |
|---|---|---|
| Memória | `memoriaMax.ts` (episódica, semântica, pessoal, operacional, agente; expira; isola; painel) | procedural, ligações, repetição/contradição, compressão, recuperação ranqueada, gravação automática; **bug**: a memória enviada ao chat não passava no esquema do servidor (faltava `fonte`) |
| Aprendizado | `cognicao/experiencias.ts`, `competencia.ts`, log do ciclo | traces do chat/agente, Trace Analyzer, roteamento por resultado |
| Persistência/cron | `ciclo/` + GitHub Actions a cada 20 min | tarefas recorrentes do dono, alertas de atraso |
| Pesquisa | `research.ts` (dossiê estruturado), `buscar_web`, `ler_pagina` | Deep Research multi-etapas com citações |
| Ferramentas | 9 ferramentas somente leitura, MCP somente leitura | execução de código/REPL isolado |

## Status por funcionalidade
### PR 1: Memória inteligente (`src/lib/memoriaInteligente.ts`)
| Item | Status | Onde / evidência |
|---|---|---|
| Persistência entre sessões | concluído (local) | localStorage; `e2e/memoria.spec.ts` |
| Episódica, semântica, procedural | concluído (local) | categoria `procedural` nova; gravação automática por conversa |
| Recuperar antes de responder (chat e agente) | concluído (local) | `recuperar()` no `Shell.tsx` e em `Agente.tsx` → `/api/agente` |
| Associar pessoas/projetos | concluído (local) | `entidades` + um salto de ligação na recuperação |
| Repetição, contradição, atualização | concluído (local) | `salvarInteligente`; conflitos aparecem no painel e o dono escolhe |
| Compressão de memórias antigas | concluído (local) | `comprimir()` (extrativa, só conversas automáticas); botão no painel; automática a 85% do teto |
| Atualizar/excluir controlado | concluído (já existia) + conflito resolvido pelo dono | painel |
Limites: similaridade por palavras (não semântica); memória fica no navegador do dono (não sincroniza entre aparelhos); pedido explícito é "memorize/guarde na memória/não esqueça que" ("lembre/anote" são comandos da agenda). Ainda não verificado em produção (só build local).

### PR 1 (cont.): Aprendizado contínuo (`src/lib/aprendizado/traces.ts`, `AprendizadoPainel.tsx`)
| Item | Status | Onde / evidência |
|---|---|---|
| Traces de cada interação (modelo real, tarefa, ferramentas, tempo, quedas) | concluído (local) | `Shell.tsx` (chat) e `Agente.tsx` (agente); `e2e/aprendizado.spec.ts` |
| Trace Analyzer (melhor modelo por tarefa, ferramentas que falham, alertas, quedas) | concluído (local) | `analisar()`; painel em Cérebro → Memória |
| Roteamento por resultados anteriores | concluído (local) | traces → `competencia` na requisição → `rotearConselho` soma ao medido em bateria; `tests/aprendizado-traces.test.ts` mostra a ordem mudando |
| Avaliação automática | parcial | só sinais óbvios (vazio, "não consegui", limite de passos, ferramentas falhando); o "Bom/Ruim" do dono manda |
| Fallback entre modelos | já existia; agora a queda vira dado | `trocas` → `caiu` → pontos negativos do modelo |
| Tarefa recorrente → recomenda skill | parcial | `sugerirSkills()` detecta e o painel recomenda; ainda não cria/instala a skill (área 7) |
| Descoberta/otimização de skills com DSPy/GEPA, benchmarks antes/depois, versionamento e reversão | pendente | DSPy/GEPA são Python; exige avaliador independente e modelo real |
| Políticas heurísticas × aprendidas | parcial | heurística pelo nome (`afinidade`) + medido; o peso do aprendido cresce com n/(n+8) |
Limites: modelos de agente não entram nos traces de modelo (o agente não informa o modelo real ainda); o servidor aceita o registro enviado pelo cliente, que só afeta o roteamento do próprio usuário (validado por `lerRegistro`, até 40 modelos).
