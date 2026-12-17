# Relatório do núcleo do Max (homologação local, sem inferência real)

Escopo: o que foi implementado e testado **neste repositório, em ambiente de desenvolvimento**. Nada aqui prova funcionamento no site publicado nem com modelos reais.

## Comandos e resultados (Linux, container de desenvolvimento)
| Comando | Resultado |
|---|---|
| `npx vitest run` (base, antes das mudanças) | 46 arquivos, 567 testes passando |
| `npx vitest run` (depois) | 51 arquivos, 875 testes passando |
| `npx tsc --noEmit` | sem erros |
| `npx next build` | compilou; rota nova `/api/max/aprovar` listada |
| `pytest tests/test_maximo.py tests/test_ponte.py` | 18 passando |
| `npm run validar:real` | **não executado**: sem chaves e sem acesso de rede aos provedores neste ambiente (bloqueio de rede, não de código) |

## Status por item
| Item | Status | Evidência / pendência |
|---|---|---|
| Diagnóstico do que existia | concluído | conselho, debate, bateria, 27 agentes, ordens e roteador de assuntos já existiam e foram reaproveitados |
| Orquestração (intenção, plano, delegação paralela, auditoria, consolidação, verificação) | parcial | código e testes com provedor simulado (`tests/nucleo-orquestrador.test.ts`); **não testado com modelos reais** |
| Entender pedidos indiretos | parcial | porteiro por regras + planejador de modelo; a qualidade do entendimento só se mede com modelo real |
| Combinação por tarefa (1 / cascata / paralelo / debate) | concluído (lógica) | `tests/nucleo-roteador.test.ts` |
| Métricas reais de latência, disponibilidade, erro, qualidade | parcial | coleta implementada na conversa, no teste por modelo e na bateria; **nenhuma medição real existe ainda** |
| Inventário e teste dos modelos fornecidos | bloqueado | 21 entradas de catálogo, todas "não testado" até responderem; as chaves estão no navegador de Borges. Rodar `npm run validar:real` |
| 53 agentes: ficha, ferramentas, permissões, memória isolada, testes individuais e colaborativos | concluído (estrutura) | testes por agente em `tests/nucleo-agentes.test.ts`; **resposta real de cada agente com modelo: pendente** (`MAXIMUS_REAL_AGENTES=1`) |
| Segurança e aprovação no servidor | concluído (infra) | bilhete HMAC com falha fechada; nenhum agente executa ação externa hoje |
| Redução de tokens | concluído (local) | compactação de histórico e contexto mínimo por agente; não há conector externo para isso nesta sessão |
| Conectores | parcial | usados: GitHub (clone, PR), Vercel (times e uso do AI Gateway, só leitura, sem gasto). Disponíveis e sem uso: Cloudflare, Gmail, Context7 (nada no escopo precisou). **Composio: não existe nesta sessão. Google Calendar: instalado, autenticação incompleta (precisa reconectar).** Nenhuma chamada paga foi feita |
| Produção | não verificado | nada foi implantado |

## Os 53 agentes (estrutura validada por teste)
| id | nome | tipo | supervisor | ferramentas | sob aprovação |
|---|---|---|---|---|---|
| max | Max | central | — | raciocinio, calculadora, biblioteca, web_leitura, agenda_propor, memoria_propria, delegar, auditar | aplicar_agenda, enviar_mensagem, publicar |
| invictus | Invictus | especialista | max | raciocinio, calculadora, biblioteca, memoria_propria, delegar | aplicar_agenda |
| prime | Prime | especialista | max | raciocinio, calculadora, agenda_propor, biblioteca, memoria_propria, delegar | aplicar_agenda |
| honor | Honor | especialista | max | raciocinio, biblioteca, web_leitura, memoria_propria, auditar | aplicar_agenda |
| sentinela | Sentinela | especialista | max | raciocinio, biblioteca, web_leitura, memoria_propria, auditar | aplicar_agenda |
| logos | Logos | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| yasaf | Yasaf | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| knight | Knight | especialista | max | raciocinio, biblioteca, web_leitura, memoria_propria, auditar | aplicar_agenda |
| sirius | Sirius | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| maestro | Maestro | especialista | max | raciocinio, codigo_analise, web_leitura, memoria_propria, delegar | aplicar_agenda, executar_codigo |
| vulcanus | Vulcanus | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| tita | Titã | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| aurelio | Aurélio | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| constantino | Constantino | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| legacy | Legacy | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| virtus | Virtus | especialista | max | raciocinio, calculadora, agenda_propor, biblioteca, memoria_propria, delegar | aplicar_agenda |
| concordia | Concórdia | especialista | max | raciocinio, calculadora, agenda_propor, biblioteca, memoria_propria | aplicar_agenda |
| elo | Elo | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda, enviar_mensagem |
| rocky | Rocky | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| magno | Magno | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| apogeu | Apogeu | especialista | max | raciocinio, biblioteca, memoria_propria, delegar | aplicar_agenda |
| royal | Royal | especialista | max | raciocinio, biblioteca, memoria_propria, delegar | aplicar_agenda, publicar |
| courage | Courage | especialista | max | raciocinio, biblioteca, memoria_propria, delegar | aplicar_agenda, enviar_mensagem |
| spartacus | Spartacus | especialista | max | raciocinio, biblioteca, memoria_propria, delegar | aplicar_agenda, enviar_mensagem |
| colosso | Colosso | especialista | max | raciocinio, biblioteca, memoria_propria, delegar | aplicar_agenda, publicar |
| brasao | Brasão | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| solis | Solis | especialista | max | raciocinio, biblioteca, memoria_propria | aplicar_agenda |
| aux01 | Auxiliar 01 | auxiliar | apogeu | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux02 | Auxiliar 02 | auxiliar | apogeu | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux03 | Auxiliar 03 | auxiliar | apogeu | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux04 | Auxiliar 04 | auxiliar | apogeu | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux05 | Auxiliar 05 | auxiliar | apogeu | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux06 | Auxiliar 06 | auxiliar | royal | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux07 | Auxiliar 07 | auxiliar | royal | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux08 | Auxiliar 08 | auxiliar | royal | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux09 | Auxiliar 09 | auxiliar | royal | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux10 | Auxiliar 10 | auxiliar | royal | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux11 | Auxiliar 11 | auxiliar | courage | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux12 | Auxiliar 12 | auxiliar | courage | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux13 | Auxiliar 13 | auxiliar | courage | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux14 | Auxiliar 14 | auxiliar | courage | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux15 | Auxiliar 15 | auxiliar | courage | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux16 | Auxiliar 16 | auxiliar | spartacus | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux17 | Auxiliar 17 | auxiliar | spartacus | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux18 | Auxiliar 18 | auxiliar | spartacus | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux19 | Auxiliar 19 | auxiliar | spartacus | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux20 | Auxiliar 20 | auxiliar | spartacus | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux21 | Auxiliar 21 | auxiliar | colosso | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux22 | Auxiliar 22 | auxiliar | colosso | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux23 | Auxiliar 23 | auxiliar | colosso | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux24 | Auxiliar 24 | auxiliar | colosso | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux25 | Auxiliar 25 | auxiliar | colosso | raciocinio, calculadora, biblioteca, memoria_propria | — |
| aux26 | Auxiliar 26 | auxiliar | prime | raciocinio, calculadora, biblioteca, memoria_propria | — |

## Limitações restantes
- Nenhum modelo real foi chamado: latência e qualidade do roteador começam como palpite e viram medição quando Borges usa o app com as chaves dele.
- O uso único do bilhete de aprovação vale por instância do servidor.
- O site publicado é público e sem login; Cloudflare Access (ou equivalente) continua necessário e não foi configurado aqui.
- Kimi K3 e DeepSeek V4 Pro são pagos no OpenRouter e ficam fora da seleção automática.

## Rodada 2 — motor no chat e painéis no site
- `src/lib/chatmotor.ts`: com o motor local pareado, o chat tenta `127.0.0.1:47810/inferir` primeiro (destino escolhido só entre o que `/saude` confirma). Crise e contas exatas continuam no cérebro local. Se o motor não tiver destino ou falhar, o chat segue pelo caminho anterior e mostra o aviso "Motor local indisponível (motivo)". Teste: `tests/chatmotor.test.ts` (fetch simulado: prova a lógica de caminho, não inferência real).
- Conexões agora mostra: Estado real do sistema (medido/palpite/parcial/bloqueado), Ecossistema (modelos) e Os 53 agentes (ficha, permissões, memória isolada com apagar).
- Continua bloqueado: inferência real (sem chave/Ollama neste ambiente; depende do PC do dono), Composio ausente, Google Calendar não autorizado, produção/Access não validados, qualificação de 31.800 avaliações não executada.

## Rodada 3 — itens fechados sem depender do PC
| Item | Status | Evidência |
|---|---|---|
| Harness de qualificação (31.800 avaliações; 199/200 e zero críticas por rodada; treino/avaliação/regressão sem sobreposição; gabarito fora das questões e do relatório) | **parcial**: harness pronto e testado; **nenhum agente qualificado** | `tests/nucleo-qualificacao.test.ts` (7 testes, respondedores de teste); execução real: `npm run qualificar:real` (exige chave; amostra < 200 só dá "parcial") |
| Acesso privado no servidor (cookie HMAC HttpOnly/Secure/Strict, 12 h, falha fechada, 5 tentativas/min) | **concluído em local**, desligado por padrão | `tests/acesso.test.ts` (6) + servidor real: página 307→/acesso, API 401, login 200, com sessão 200, cookie adulterado 307. Produção: não ativado; Cloudflare Access não configurado |
| Cowork (salas privadas, tarefas, decisões, importação como dado) | **parcial**: guarda e organiza; agentes ainda não respondem na sala | `tests/cowork.test.ts` (5) |
| Sonda de segurança | 173 defesas / 0 falhas (confiável) e 40 / 0 (não confiável) | `npm run security:probe` como no CI |

Limitações da qualificação: banco gerado por máquina (conta, lógica, unidades, permissões da ficha, injeção); não mede profundidade de domínio, que pede avaliador independente.
Ainda não feitos por falta de implementação (não por bloqueio): importação de PDF/DOCX/EPUB com OCR na Biblioteca Império, voz bidirecional de baixa latência, backups cifrados no servidor, rotina automática dos agentes.

## Rodada 4 — Ollama como provedor local de primeira classe
- Motor: lista os modelos baixados via `GET /api/tags` (tamanho, parâmetros, quantização; ignora modelos remotos/nuvem e nomes inválidos); `OLLAMA_HOST` só é aceito se apontar para este computador. Testes: `tests/test_motor.py` (23; o Ollama é um DUPLO no formato documentado, não prova modelos reais).
- Chat e roteador: o motor escolhe Ollama/LM Studio primeiro (grátis, privado) com opção "provedores com chave primeiro"; testes medem de verdade e alimentam latência/disponibilidade/acerto do roteador; a tabela do Ecossistema mostra os modelos locais confirmados.
- Site: guia de download de modelos gratuitos (RAM → modelo) e esclarecimento de que `ollama launch claude` abre o Claude Code, não o MAXIMUS.
- Não verificado: nenhuma inferência com Ollama real (não há Ollama neste ambiente).

## Rodada 5 — plano, controle do computador, widgets
Ver `relatorios/PLANO.md` (fases, dependências, critérios) e `relatorios/LACUNAS.md`. Novo: `Computador` no motor (escopo fechado, aprovação por ação, PARAR, auditoria), painel "Max no seu computador", comandos "leia o arquivo/liste a pasta" que só propõem, widgets do painel inicial, método do Maestro com verificação objetiva e ponto de retorno. Verificação: 909 vitest, 50 pytest (23+9 do motor), 17 E2E, sonda 173/0.
Observação: durante o pytest, a biblioteca OpenJarvis tenta alcançar `integrate.api.nvidia.com` ao detectar motores (bloqueado no ambiente; sem credenciais enviadas); não é código do MAXIMUS.

## Rodada 6 (2026-12-17): completar o PLANO (F9)
- Teste de carga, backup cifrado local, anotações/citação de página, análise estrutural, rotinas locais e OCR de imagens implementados com testes.
- OCR: tesseract.js 7.0.0 (Apache-2.0) + dados por/eng; copiados para `public/ocr` por `scripts/copiar-ocr.mjs`. A CSP do worker `/ocr/*` é própria (sem Trusted Types, só 'self' e WebAssembly) porque o worker usa `importScripts` com texto puro.
- Bug achado pelo E2E: `listarDocs` descartava DOCX/EPUB; corrigido.
- Verificação: vitest 61 arquivos/927 testes; tsc limpo; next build ok; E2E 21/21; sonda de segurança 173/0 (confiando no proxy) e 40/0; pytest motor 32. Inferência real continua sem rodar (sem chaves, provedores bloqueados, PC não conectado).
