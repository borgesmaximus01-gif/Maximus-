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
| Tarefa recorrente → recomenda skill | concluído (local) | `sugerirSkills()` → `rascunhoDeCandidata()` → rascunho que o dono ativa (área 7) |
| Otimização de skills no estilo GEPA, benchmark antes/depois, versionamento e reversão | concluído (local), com ressalva de nome | algoritmo reflexivo + Pareto reescrito em TypeScript (`skills/otimizar.ts`); **não usa as bibliotecas DSPy/GEPA** (Python) |
| Políticas heurísticas × aprendidas | parcial | heurística pelo nome (`afinidade`) + medido; o peso do aprendido cresce com n/(n+8) |
Limites: modelos de agente não entram nos traces de modelo (o agente não informa o modelo real ainda); o servidor aceita o registro enviado pelo cliente, que só afeta o roteamento do próprio usuário (validado por `lerRegistro`, até 40 modelos).


## Execução de ferramentas (`src/lib/exec/`, `ExecutorPainel.tsx`)
| Item | Status | Evidência |
|---|---|---|
| Python real, isolado, REPL persistente | concluído (local) | Pyodide 314.0.8 (WebAssembly, MPL-2.0) servido de `/pyodide/` (mesma origem, sem CDN); `tests/exec.test.ts` roda Python de verdade; `e2e/exec.spec.ts` roda no build de produção **sob a CSP real**, sem violações |
| Terminal isolado, arquivos (ler, criar, editar, organizar) | concluído (local) | `terminal.ts`: pwd cd ls cat echo mkdir touch rm mv cp head tail wc grep find python, `;` `&&` `\|` `>` `>>`; não é o shell do computador; caminhos fora do ambiente são recusados |
| Isolamento | concluído (local) | worker sem DOM/cookies/localStorage; `socket`, `subprocess`, `js`, `ctypes` bloqueados; `fetch`/XHR/WebSocket/IndexedDB removidos do worker; limites de código, saída, arquivos e bytes; prazo com encerramento forçado |
| CodeAct (escreve, executa, vê o erro, corrige) | concluído (local) | `codeact.ts`; o modelo vê a saída real; o teste mostra o erro real voltando ao modelo |
| Calculadora, HTTP com proteção SSRF, busca web, MCP, encadeamento | já existiam | `agente/ferramentas.ts`, `web/leitor.ts`, `extensoes/mcp.ts` |
| REPL de JavaScript | não feito, de propósito | a CSP proíbe `eval` de JS; o REPL é Python |
| Persistência dos arquivos do ambiente | parcial | duram enquanto a aba estiver aberta (memória do worker) |
Observação: a execução roda no navegador do dono; o servidor só conversa com o modelo (`/api/turno`).

## Skills (`src/lib/skills/`, `SkillsPainel.tsx`)
| Item | Status | Evidência |
|---|---|---|
| Catálogo global / pessoal / projeto, com precedência projeto > pessoal > global | concluído (local) | `catalogo.ts`; `tests/skills.test.ts` |
| Agentes escolhem a skill pela tarefa; skill pessoal segue ao agente | concluído (local) | `escolher()` + `skillsExtras` em `/api/agente`; `e2e/skills.spec.ts` confere o corpo da requisição e o trace |
| Autorização por agente | concluído (local) | campo `agentes` |
| Desempenho por skill (com × sem) | concluído (local) | `desempenho()`/`comparar()` sobre os traces; só com amostra mínima |
| Duplicadas e sobrepostas | concluído (local) | `higiene()` |
| Instalar de fora (anthropics/skills, obra/superpowers) | parcial | `/api/skills/fonte` (hosts fixos, repositórios permitidos, só licença livre, bloqueio de injeção, texto recortado, instala como **rascunho**). Testado com `fetch` simulado: a API do GitHub está bloqueada neste sandbox, então a listagem real só será verificada em produção. Várias skills oficiais têm licença própria e são recusadas por isso |
| Criar skill de tarefa recorrente | concluído (local) | `rascunhoDeCandidata()` usa só o que está nos traces |
| Otimização reflexiva (estilo GEPA) com antes/depois | concluído (local) | `otimizar.ts`: reflexão sobre falhas, frente de Pareto, validação separada, orçamento de chamadas, avaliador determinístico. Os testes usam um **dublê de modelo** para provar o algoritmo; com modelo real a melhora depende do modelo |
| Versionamento, reversão, aprovação antes de alterar | concluído (local) | alteração só entra como proposta; reverter cria nova versão |

## Orquestrador (`src/lib/orquestrador/`, `OrquestradorPainel.tsx`)
| Item | Status | Evidência |
|---|---|---|
| Escolha entre simples, ReAct, CodeAct, orquestrador, material longo e rotina persistente | concluído (local) | regras explícitas com motivo; `tests/orquestrador.test.ts`; você pode trocar à mão |
| Divisão em subtarefas com dependências, delegação, consolidação, sem laço | concluído (local) | plano validado (ciclos, repetidas); teto de chamadas; 2ª chance por subtarefa |
| Retomada de tarefa longa sem perder o que já deu certo | concluído (local) | estado salvo a cada subtarefa; teste mostra que só a pendente roda de novo |
| Material longo (RLM) | parcial | leitura por partes e combinação recursiva, **inspirada** em RLM; não é o RLM do artigo (que dá ao modelo um REPL sobre o contexto) |
| Evitar modelo caro | concluído (local) | pergunta direta usa o modelo leve; o pesado só no orquestrador |

## Hardware, motores locais e telemetria
| Item | Status | Evidência |
|---|---|---|
| Detectar CPU, memória, GPU | parcial, por limite do navegador | núcleos, `deviceMemory` (teto de 8 GB no Chrome), WebGPU (adaptador, maior bloco). **Não existe leitura de VRAM nem de uso de GPU**; a recomendação de modelo é estimativa e diz isso |
| Ollama, llama.cpp, vLLM, SGLang | concluído (local), com ressalva | sondagem em 127.0.0.1 (portas padrão), lista de modelos, chat em fluxo pela API compatível com OpenAI, medição de 1º pedaço e tokens/s; **precisa que o motor autorize o navegador (CORS)**; `tests/motores.test.ts` e `e2e/motores.spec.ts` (motores simulados em localhost; nenhum motor real foi rodado aqui, não há GPU nem modelos) |
| Fallback entre motores/modelos | concluído (local) | ordem escolhida → próximo → modelo do navegador → cérebro local; cada queda é registrada e avisada; também registra trace |
| Telemetria por agente, tarefa, modelo, motor | concluído (local) | `telemetria.ts`: latência (média, p95), acertos, quedas, tokens **estimados**, CSV |
| CPU/GPU por processo, temperatura, energia | não medido | o navegador não oferece; energia só estimada com os watts que o dono informar |
| Custo | R$ 0,00 por construção | só cotas gratuitas e o aparelho do dono; não lê fatura de provedor |

## API compatível com OpenAI e health check
| Item | Status | Evidência |
|---|---|---|
| `/api/v1/chat/completions` (JSON e streaming SSE), `/api/v1/models` | concluído (local) | `tests/api-openai.test.ts`; formato de erro da OpenAI; usa o fluxo real do provedor; `usage` é estimado |
| Segurança | concluído (local) | desligada até definir `MAXIMUS_API_KEY` (24+ caracteres); Bearer comparado em tempo constante; limite por IP; só chaves do servidor; recusa `tools`, `n>1`, imagens etc. em voz alta |
| Health check | concluído (local) | `/api/saude` público e mínimo (status, versão, commit); com a chave: processo, IA e `?profundo=1` faz chamada real ao modelo e mede a latência |
| Persistência | parcial | a API é sem estado, como a da OpenAI; a memória, os traces e as skills ficam no navegador do dono. Persistência no servidor exigiria banco de dados (Cloudflare D1/Vercel Marketplace): não configurado |

## Os 10 testes funcionais pedidos
| # | Teste | Evidência |
|---|---|---|
| 1 | Pesquisa com relatório | `e2e/pesquisa.spec.ts`, `tests/pesquisa-profunda.test.ts` |
| 2 | Memorizar e recuperar em outra sessão | `e2e/memoria.spec.ts` (recarrega a página) |
| 3 | Agendar tarefa e execução automática | `e2e/proativo.spec.ts` (relógio simulado) |
| 4 | Briefing diário | `tests/proativo.test.ts`, `e2e/proativo.spec.ts` |
| 5 | Programar com escrita e execução de código | `tests/exec.test.ts` (CodeAct), `e2e/exec.spec.ts` |
| 6 | Recomendar skill para tarefa recorrente | `tests/skills.test.ts`, `e2e/skills.spec.ts` |
| 7 | Avaliar modelos, roteador escolhe o melhor | `tests/aprendizado-traces.test.ts` (a ordem do roteamento muda com os resultados) |
| 8 | Traces melhorando decisões | `e2e/aprendizado.spec.ts` (a competência aprendida segue na requisição seguinte) |
| 9 | Fallback ao desconectar um modelo | `tests/motores.test.ts`, `e2e/motores.spec.ts`, `tests/conselho-fallback.test.ts` |
| 10 | Tarefas longas sem perder estado | `tests/orquestrador.test.ts` (retomada), `tests/pesquisa-profunda.test.ts` (retomada), rotinas com recuperação das perdidas |

## Limites gerais (sem rodeio)
- No navegador, as rotinas só rodam com o app aberto (recuperam as perdidas ao abrir). Com o app fechado, rodam no GitHub Actions (gratuito, a cada 20 min) depois que o dono ativa o ciclo e cola o pacote no segredo `MAXIMUS_ROTINAS` (docs/CICLO.md). Sem essa ativação, nada roda em segundo plano.
- O app é de um dono só: memória, traces, skills e arquivos do ambiente ficam no navegador dele.
- O Pyodide (~14 MB) é baixado na primeira execução de código, não no carregamento do app.
- Evidência dos 10 testes: docs/evidencias/testes-funcionais.md.
- "Concluído (local)" significa implementado, testado e com evidência no build de produção local. Produção: ver a seção abaixo.

## Avaliação de componentes reais (OpenJarvis, GEPA, DSPy)

**OpenJarvis (Apache-2.0).** É um aplicativo em Python 3.11+ com extensão em Rust, instalado na máquina (`uv`, Ollama, GUI própria). Não é uma biblioteca que se embute em Next.js/Vercel: não roda em função serverless e importá-lo inteiro contraria a regra de não copiar o projeto. Decisão: **adaptar as ideias** (já feito: agentes de pesquisa, digest, orquestrador, ReAct/CodeAct, traces, skills no formato `SKILL.md` do agentskills.io, motores locais) e **não copiar código**. Para quem quiser o OpenJarvis real ao lado: ele fala com o Maximus pelo mesmo caminho dos motores locais (API compatível com OpenAI em localhost), mas isso só foi **documentado, não testado** aqui (não há OpenJarvis instalado neste ambiente).

**GEPA (MIT, `pip install gepa`).** Integrado de verdade como executor opcional: `scripts/gepa/otimizar_skill.py` usa `gepa.optimize_anything` (versão fixada em `scripts/gepa/requirements.txt`) sobre o mesmo formato de skill/casos do app. Evidência: `python scripts/gepa/otimizar_skill.py --selftest` roda o GEPA real de ponta a ponta com modelos **de mentira** (agente e refletor simulados) e a nota sobe de 0,0 para 1,0; isso prova o encanamento, **não** a qualidade com IA real. Com modelo real (Ollama local ou cota gratuita): `LM_BASE_URL=... LM_MODEL=... python scripts/gepa/otimizar_skill.py skill.json`. Status: **parcial**, falta rodar com modelo real (precisa de um modelo gratuito acessível, que este ambiente não tem). O otimizador em TypeScript do app continua sendo o caminho online; o GEPA é o caminho offline mais forte.

**DSPy (MIT).** Oferece o mesmo algoritmo (`dspy.GEPA`), mas exige programar o fluxo em módulos DSPy; como o GEPA direto já cobre o caso, DSPy não foi adicionado (evita framework redundante).

## Ativar a API compatível com OpenAI

Uma linha: gere a chave com `openssl rand -hex 32` (ou `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`), guarde-a no gerenciador de senhas e cadastre como variável de ambiente `MAXIMUS_API_KEY` (Vercel → Settings → Environment Variables, Production) e redeploy; clientes usam `Authorization: Bearer <chave>` em `https://maximus-virtus-honor.vercel.app/api/v1`. Sem a variável, a API continua desligada (resposta 404/401). Cabe a você criar o segredo: eu não gero nem exponho chaves.

## Site ativo e Cloudflare

A produção é a **Vercel** (`https://maximus-virtus-honor.vercel.app`, rastreável por `/api/saude`). O Worker `maximus` da Cloudflare (`maximus.maximus-app.workers.dev`) é outro aplicativo, com a lista de agentes em um único `worker.js` empacotado: não é gerado por este repositório e não foi alterado. Publicar este app lá exigiria um adaptador (OpenNext para Cloudflare) e um token de deploy da Cloudflare, que não existem neste ambiente. URL única adotada: a da Vercel.
