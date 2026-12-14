# Evidência dos 10 testes funcionais (Jarvis no Maximus)

Gerado em 2026-12-14 sobre o commit da branch de trabalho, neste ambiente (Linux, sem GPU, sem chaves de provedor). **Nível: local, no build de produção (`next build` + `next start`).** Playwright contra o site publicado não foi possível: este ambiente não alcança `*.vercel.app` e o site é privado atrás do login da Vercel. Para repetir contra o site publicado, logado: `PW_BASE_URL=https://maximus-virtus-honor.vercel.app npx playwright test` (a navegação autenticada é por sua conta).

Resultado geral: `tsc --noEmit` limpo; vitest 109 arquivos / 1195 testes passando; Playwright 37/37 no build de produção local.

| # | Teste pedido | Onde está provado | Resultado |
|---|---|---|---|
| 1 | Pesquisa complexa, cruzar fontes, relatório | `e2e/pesquisa.spec.ts`, `tests/pesquisa-profunda.test.ts` | passou |
| 2 | Memorizar e recuperar em outra sessão | `e2e/memoria.spec.ts`, `tests/memoria-inteligente.test.ts` | passou |
| 3 | Agendar tarefa e execução automática | `e2e/proativo.spec.ts` (relógio simulado); servidor: `tests/rotinas-servidor.test.ts` + execução real da CLI (abaixo) | passou |
| 4 | Briefing com calendário, e-mails e notícias | `e2e/proativo.spec.ts` (fontes simuladas na rede), `tests/proativo.test.ts` | passou, com ressalva: fontes do Google simuladas; com conta real depende do login do dono |
| 5 | Programar com escrita e execução | `e2e/exec.spec.ts` (Pyodide real no navegador), `tests/exec.test.ts` | passou (o modelo é dublê; a execução do código é real) |
| 6 | Tarefa recorrente → recomenda skill | `e2e/skills.spec.ts`, `tests/skills.test.ts` | passou |
| 7 | Avaliar modelos, roteador escolhe o melhor | `tests/aprendizado-traces.test.ts`, `tests/motores-contrato.test.ts` (ranking por velocidade medida em HTTP real) | passou |
| 8 | Traces melhoram decisões futuras | `e2e/aprendizado.spec.ts` | passou |
| 9 | Desconectar modelo e testar fallback | `tests/motores-contrato.test.ts` (servidor real é desligado e a conversa continua no seguinte), `e2e/motores.spec.ts`, `tests/conselho-fallback.test.ts` | passou |
| 10 | Tarefa longa sem perder estado | `tests/orquestrador.test.ts`, `e2e/orquestrador.spec.ts`, `e2e/pesquisa.spec.ts` (retoma após queda) | passou |

## Execução real das rotinas no servidor (CLI, sem app aberto)
```
$ npm run rotinas -- tick     # 1ª vez: rotina vencida
{"ok":true,"rotinas":1,"executadas":1,"novosAlertas":1}
$ npm run rotinas -- tick     # reinício, 2ª vez: nada repete
{"ok":true,"rotinas":1,"executadas":0,"novosAlertas":0}
$ head -c 40 rotinas-estado.json   -> selado:0Fs0u1GdbUVm1/FQ2Kgl/...   (cifrado)
$ MAXIMUS_CICLO_CHAVE= npm run rotinas -- tick   -> recusa gravar a agenda em claro
```
Isto roda o código real, mas **não** é o GitHub Actions: o fluxo agendado só roda depois que o dono ativa o ciclo (`CICLO_ATIVO=1`, chave e segredo `MAXIMUS_ROTINAS`).

## Lista dos testes que cobrem os itens acima (vitest, 11 arquivos, 138 testes)
```
 ✓ tests/motores-contrato.test.ts > contrato dos motores locais (HTTP real em localhost) > sonda cada formato e acusa o motor que não está ligado
 ✓ tests/conselho-fallback.test.ts > novos provedores no cabeçalho e no servidor > Cloudflare e Mistral: endereço fixo, token separado do ID da conta, cada chave só no seu provedor
 ✓ tests/conselho-fallback.test.ts > novos provedores no cabeçalho e no servidor > chave do Cloudflare sem ID da conta válido: cabeçalho recusado
 ✓ tests/motores-contrato.test.ts > contrato dos motores locais (HTTP real em localhost) > conversa em streaming (SSE) e devolve o texto inteiro
 ✓ tests/conselho-fallback.test.ts > fallback explícito, modelo real e juiz de reserva > uma voz cai (429): uma reserva assume, a troca é avisada e os modelos reais vêm no fim
 ✓ tests/conselho-fallback.test.ts > fallback explícito, modelo real e juiz de reserva > o juiz cai: outra voz escreve a síntese e a troca é registrada
 ✓ tests/conselho-fallback.test.ts > fallback explícito, modelo real e juiz de reserva > conversa curta: o juiz cai e a próxima voz responde, com o nome real no fim
 ✓ tests/conselho-fallback.test.ts > fallback explícito, modelo real e juiz de reserva > rota sem fluxo (agentes) também devolve os modelos reais
 ✓ tests/conselho-fallback.test.ts > roteamento por tarefa > em código, as vozes de código sobem; as que sobram viram reservas; o juiz fica
 ✓ tests/conselho-fallback.test.ts > roteamento por tarefa > de ponta a ponta: pergunta de código chama no máximo 4 vozes mais a síntese e informa a tarefa
 ✓ tests/conselho-fallback.test.ts > /api/modelos (catálogo vivo) > lista com a chave do usuário, no endereço fixo do provedor, e filtra o que não é chat
 ✓ tests/conselho-fallback.test.ts > /api/modelos (catálogo vivo) > Cloudflare usa o endereço de busca de modelos de texto da própria conta
 ✓ tests/motores-contrato.test.ts > contrato dos motores locais (HTTP real em localhost) > mede e ranqueia: o motor mais rápido vem primeiro
 ✓ tests/conselho-fallback.test.ts > /api/modelos (catálogo vivo) > recusa provedor desconhecido, URL no lugar do nome, chave curta, outra origem e GET; chave recusada vira 401
 ✓ tests/motores-contrato.test.ts > contrato dos motores locais (HTTP real em localhost) > fallback: desligando o motor preferido, o roteador troca para o seguinte e a conversa continua
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > planeja, busca em todas as fontes ao mesmo tempo, acha contradição e lacuna, pesquisa de novo e fecha com fontes verificadas
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > registra a contradição e descarta fonte inexistente na análise
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > uma fonte fora do ar não derruba a pesquisa e vira aviso
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > plano ilegível: usa a própria pergunta
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > conteúdo de fonte é dado: ordem escondida na página não vira instrução ao modelo
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > pesquisa longa interrompida retoma do estado salvo, sem refazer o que já fez
 ✓ tests/pesquisa-profunda.test.ts > pesquisa profunda > utilitários
 ✓ tests/pesquisa-profunda.test.ts > rota /api/pesquisa > sem IA configurada avisa e não inventa nada; entrada inválida é recusada
 ✓ tests/aprendizado-traces.test.ts > traces e avaliação > persiste e relê (outra sessão)
 ✓ tests/aprendizado-traces.test.ts > traces e avaliação > extrai o id do modelo e a tarefa do rótulo
 ✓ tests/aprendizado-traces.test.ts > traces e avaliação > avaliação automática pega falhas óbvias e não promete qualidade
 ✓ tests/aprendizado-traces.test.ts > traces e avaliação > o feedback do dono manda sobre a avaliação automática
 ✓ tests/aprendizado-traces.test.ts > Trace Analyzer > acha o melhor modelo por tarefa (mínimo de amostras), quedas, ferramentas ruins e alertas
 ✓ tests/aprendizado-traces.test.ts > Trace Analyzer > modelo com poucas amostras não vira 'melhor'
 ✓ tests/aprendizado-traces.test.ts > Trace Analyzer > detecta tarefa recorrente e sugere skill
 ✓ tests/aprendizado-traces.test.ts > os traces mudam as decisões futuras (roteamento) > sem traces a ordem é a de antes; com traces, o modelo que vai bem sobe e o que cai desce
 ✓ tests/aprendizado-traces.test.ts > os traces mudam as decisões futuras (roteamento) > registro vindo de fora é revalidado: lixo não muda a ordem
 ✓ tests/aprendizado-traces.test.ts > os traces mudam as decisões futuras (roteamento) > registro dos traces soma ao medido e passa pelo esquema do servidor
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > pergunta direta é simples e leve
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > cálculo e programação vão para CodeAct
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > consulta externa vai para ReAct
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > pedido com várias partes dependentes vai para o orquestrador (modelo pesado)
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > material enorme vai para leitura por partes
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > o que se repete vira rotina persistente
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > sem ambiente de execução não escolhe CodeAct
 ✓ tests/orquestrador.test.ts > escolha de estratégia (explicável, sem gastar modelo) > sempre explica o motivo
 ✓ tests/orquestrador.test.ts > validação do plano > ordena em camadas respeitando dependências
 ✓ tests/orquestrador.test.ts > validação do plano > recusa ciclo, dependência inexistente, id repetido e subtarefa repetida
 ✓ tests/orquestrador.test.ts > orquestrar > planeja, executa em ordem passando o resultado da dependência, consolida e salva a cada passo
 ✓ tests/orquestrador.test.ts > orquestrar > retoma sem refazer o que já deu certo (tarefa longa que não perde estado)
 ✓ tests/orquestrador.test.ts > orquestrar > respeita o teto de chamadas e não entra em laço
 ✓ tests/orquestrador.test.ts > orquestrar > plano inválido duas vezes: falha com explicação, sem executar nada
 ✓ tests/orquestrador.test.ts > contexto longo (leitura por partes) > lê bloco a bloco, acha o fato escondido no meio e responde citando o trecho
 ✓ tests/orquestrador.test.ts > contexto longo (leitura por partes) > sem nada relevante, diz isso em vez de inventar
 ✓ tests/orquestrador.test.ts > contexto longo (leitura por partes) > recusa material com blocos demais
 ✓ tests/motores.test.ts > hardware: só o que o navegador informa > sem WebGPU nenhum modelo do navegador cabe e não há recomendação
 ✓ tests/motores.test.ts > hardware: só o que o navegador informa > GPU grande: recomenda o maior que cabe com folga; GPU pequena: só os leves
 ✓ tests/motores.test.ts > hardware: só o que o navegador informa > não quebra se o adaptador falhar
 ✓ tests/motores.test.ts > sondagem dos motores (Ollama, llama.cpp, vLLM, SGLang) > só fala com 127.0.0.1 nas portas padrão
 ✓ tests/motores.test.ts > sondagem dos motores (Ollama, llama.cpp, vLLM, SGLang) > lê os modelos de cada formato e reporta a latência
 ✓ tests/motores.test.ts > sondagem dos motores (Ollama, llama.cpp, vLLM, SGLang) > motor desligado ou sem autorização aparece como indisponível, com o motivo
 ✓ tests/motores.test.ts > escolha e fallback > usa o primeiro disponível da ordem
 ✓ tests/motores.test.ts > escolha e fallback > cai para o próximo explicando por quê; o modelo pedido precisa estar instalado
 ✓ tests/motores.test.ts > escolha e fallback > sem nada disponível: nulo
 ✓ tests/motores.test.ts > escolha e fallback > persiste e valida a configuração
 ✓ tests/motores.test.ts > escolha e fallback > as portas dos motores não colidem e as URLs são locais
 ✓ tests/motores.test.ts > conversa no motor (API compatível com OpenAI, em fluxo) > monta o texto aos pedaços e manda stream:true
 ✓ tests/motores.test.ts > conversa no motor (API compatível com OpenAI, em fluxo) > erro HTTP vira exceção
 ✓ tests/motores.test.ts > chat com motor local e fallback quando um motor desconecta (teste funcional 9) > responde pelo primeiro motor e identifica o modelo real
 ✓ tests/motores.test.ts > chat com motor local e fallback quando um motor desconecta (teste funcional 9) > o motor 1 cai no meio: assume o 2, registra a queda e não perde a resposta
 ✓ tests/motores.test.ts > chat com motor local e fallback quando um motor desconecta (teste funcional 9) > todos caem: devolve o cérebro local e avisa, sem inventar resposta de IA
 ✓ tests/motores.test.ts > chat com motor local e fallback quando um motor desconecta (teste funcional 9) > contas exatas nem chegam ao motor
 ✓ tests/motores.test.ts > telemetria por agente e tarefa > agrega por agente com latência, tokens estimados e quedas; custo é zero
 ✓ tests/motores.test.ts > telemetria por agente e tarefa > energia só com os watts do dono, e rotulada como estimativa no CSV
 ✓ tests/motores.test.ts > telemetria por agente e tarefa > agrupa por motor, tarefa e modelo
 ✓ tests/motores.test.ts > telemetria por agente e tarefa > estimativas e amostra do navegador sem inventar
 ✓ tests/motores.test.ts > avaliação de backends (medição real do tempo) > cronometra primeiro pedaço e total, e ranqueia por velocidade; quem falha vai para o fim
 ✓ tests/memoria-inteligente.test.ts > ligações entre pessoas e projetos > extrai nomes, projeto e @menção sem pegar início de frase
 ✓ tests/memoria-inteligente.test.ts > repetição, atualização e contradição > não duplica o que já está guardado
 ✓ tests/memoria-inteligente.test.ts > repetição, atualização e contradição > atualiza o valor no lugar e devolve o texto anterior
 ✓ tests/memoria-inteligente.test.ts > repetição, atualização e contradição > origem automática não reescreve item do dono: vira conflito ou novo
 ✓ tests/memoria-inteligente.test.ts > repetição, atualização e contradição > assuntos diferentes ficam separados
 ✓ tests/memoria-inteligente.test.ts > o que lembrar de uma conversa > pedido explícito vira fato; pronome pessoal vira pessoal
 ✓ tests/memoria-inteligente.test.ts > o que lembrar de uma conversa > 'guarde' sem 'que' ou 'na memória' não é pedido de memória
 ✓ tests/memoria-inteligente.test.ts > o que lembrar de uma conversa > procedimento vira procedural; conversa com substância vira episódica; saudação não vira nada
 ✓ tests/memoria-inteligente.test.ts > persistência entre sessões e recuperação antes de responder > memoriza numa sessão e recupera em outra (armazenamento reaberto)
 ✓ tests/memoria-inteligente.test.ts > persistência entre sessões e recuperação antes de responder > pessoal só aparece em pergunta pessoal; agente é isolado; expirado some
 ✓ tests/memoria-inteligente.test.ts > persistência entre sessões e recuperação antes de responder > 'como fazer' prefere procedimento e liga itens pela mesma entidade
 ✓ tests/memoria-inteligente.test.ts > persistência entre sessões e recuperação antes de responder > o que o chat envia passa no esquema do servidor
 ✓ tests/memoria-inteligente.test.ts > compressão > resume episódios automáticos antigos, guarda as fontes e poupa o que é do dono
 ✓ tests/memoria-inteligente.test.ts > compressão > não comprime o que é recente nem grupos pequenos
 ✓ tests/memoria-inteligente.test.ts > compressão > memória cheia: a conversa nova ainda é guardada comprimindo o antigo
 ✓ tests/rotinas-servidor.test.ts > rotinas com o app fechado (servidor) > o pacote exportado volta igual e recusa lixo
 ✓ tests/rotinas-servidor.test.ts > rotinas com o app fechado (servidor) > executa o que venceu, alerta tarefa atrasada e agenda a próxima; não repete no passo seguinte (reinício)
 ✓ tests/rotinas-servidor.test.ts > rotinas com o app fechado (servidor) > rotina de agente usa a inferência real injetada; sem inferência falha com motivo e não inventa
 ✓ tests/rotinas-servidor.test.ts > rotinas com o app fechado (servidor) > perdidas enquanto o servidor ficou parado viram uma execução com a contagem
 ✓ tests/rotinas-servidor.test.ts > rotinas com o app fechado (servidor) > mesclar: definição vem do dono, andamento vem do servidor (mesma rotina) e rotina nova entra
 ✓ tests/rotinas-servidor.test.ts > rotinas com o app fechado (servidor) > aplicarResultado traz alertas e andamento do servidor para o app, sem duplicar
 ✓ tests/proativo.test.ts > cron > diário, semanal e mensal viram expressões válidas
 ✓ tests/proativo.test.ts > cron > calcula a próxima execução
 ✓ tests/proativo.test.ts > cron > segunda-feira 9h a partir de segunda 7h é hoje às 9h
 ✓ tests/proativo.test.ts > cron > mensal dia 31 pula meses curtos
 ✓ tests/proativo.test.ts > cron > faixas, listas e passos
 ✓ tests/proativo.test.ts > rotinas: estado, recuperação e reinicialização > cria, valida e persiste
 ✓ tests/proativo.test.ts > rotinas: estado, recuperação e reinicialização > execuções perdidas viram uma só, contadas, e a próxima parte de agora
 ✓ tests/proativo.test.ts > rotinas: estado, recuperação e reinicialização > de ponta a ponta: executa sozinha, grava alerta e estado, e uma 'reinicialização' (novo processo) continua de onde parou
 ✓ tests/proativo.test.ts > rotinas: estado, recuperação e reinicialização > rotina interrompida no meio (sem próxima) é reagendada
 ✓ tests/proativo.test.ts > rotinas: estado, recuperação e reinicialização > ação de agente sem IA falha com motivo, nunca inventa
 ✓ tests/proativo.test.ts > Morning Digest > junta agenda, tarefas, e-mails importantes, notícias e conflitos de fontes diferentes
 ✓ tests/proativo.test.ts > Morning Digest > conflito entre tarefa e compromisso do Google, e entre tarefas
 ✓ tests/proativo.test.ts > Morning Digest > fonte não conectada aparece como tal; seção desligada some
 ✓ tests/proativo.test.ts > Morning Digest > importância do e-mail é por palavras e descarta promoção
 ✓ tests/skills.test.ts > catálogo e hierarquia > projeto vence pessoal, que vence global; projeto só vale no seu projeto
 ✓ tests/skills.test.ts > catálogo e hierarquia > respeita agentes autorizados e desativação
 ✓ tests/skills.test.ts > catálogo e hierarquia > desempenho real reordena a escolha
 ✓ tests/skills.test.ts > catálogo e hierarquia > persiste e relê do armazenamento
 ✓ tests/skills.test.ts > versões, aprovação e reversão > alteração só entra com aprovação; reverter preserva o histórico
 ✓ tests/skills.test.ts > versões, aprovação e reversão > recusa instruções perigosas na criação e na proposta
 ✓ tests/skills.test.ts > higiene > acha duplicadas e sobrepostas
 ✓ tests/skills.test.ts > tarefa recorrente vira skill (teste funcional 6) > detecta a repetição e gera rascunho fiel aos traces; o rascunho não é usado até ser aprovado
 ✓ tests/skills.test.ts > tarefa recorrente vira skill (teste funcional 6) > mede desempenho da skill contra execuções sem skill
 ✓ tests/skills.test.ts > importação de skills de fora > lê o SKILL.md e só aceita licença livre
 ✓ tests/skills.test.ts > importação de skills de fora > barra skill com injeção de prompt e não aceita lixo
 ✓ tests/skills.test.ts > importação de skills de fora > só consulta repositórios permitidos e caminhos limpos
 ✓ tests/skills.test.ts > otimização reflexiva (estilo GEPA) > critérios determinísticos
 ✓ tests/skills.test.ts > otimização reflexiva (estilo GEPA) > melhora de verdade, mede antes/depois na validação e respeita o orçamento
 ✓ tests/skills.test.ts > otimização reflexiva (estilo GEPA) > não propõe nada quando não melhora
 ✓ tests/skills.test.ts > otimização reflexiva (estilo GEPA) > descarta candidata perigosa e exige casos suficientes
 ✓ tests/skills.test.ts > otimização reflexiva (estilo GEPA) > o resultado entra como PROPOSTA, nunca direto
 ✓ tests/exec.test.ts > sandbox Python > executa e mantém o REPL entre chamadas
 ✓ tests/exec.test.ts > sandbox Python > devolve erro real sem quebrar o ambiente
 ✓ tests/exec.test.ts > sandbox Python > não alcança rede, subprocessos nem o js do navegador
 ✓ tests/exec.test.ts > sandbox Python > limita a saída
 ✓ tests/exec.test.ts > sandbox Python > Python lê o que o terminal escreveu e vice-versa
 ✓ tests/exec.test.ts > caminhos > recusa escapar da raiz
 ✓ tests/exec.test.ts > caminhos > terminal recusa caminho fora
 ✓ tests/exec.test.ts > terminal > cria, lista, copia, move, apaga, filtra e conta
 ✓ tests/exec.test.ts > terminal > && para no primeiro erro; comando desconhecido é 127
 ✓ tests/exec.test.ts > terminal > roda script Python do arquivo e propaga o erro
 ✓ tests/exec.test.ts > CodeAct > escreve, executa, vê o erro, corrige e responde
 ✓ tests/exec.test.ts > CodeAct > desiste com honestidade depois das tentativas
 ✓ tests/exec.test.ts > CodeAct > sem código: não inventa resultado
 ✓ tests/exec.test.ts > CodeAct > extrai o bloco python
 Test Files  11 passed (11)
      Tests  138 passed (138)
```
