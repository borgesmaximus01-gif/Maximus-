# Lista única de lacunas — pedido original e instruções do projeto

Atualizada em 2026-12-17 (branch `claude/project-thread-5p9q2g`, PR #38). Estados: concluído (implementação + teste + evidência), parcial, pendente (falta implementar; depende só de trabalho), bloqueado (causa externa). "Local" ≠ homologação ≠ produção: **nada abaixo foi validado em produção**.

## P0 — segurança, privacidade, autenticação, inferência real
| Item | Estado | Evidência / causa exata | Ação mínima que só o Borges pode fazer |
|---|---|---|---|
| Inferência real ponta a ponta (modelos, 53 agentes, roteador) | **bloqueado** | Ambiente de desenvolvimento sem chaves e com provedores fora da lista de rede (403 do proxy). Código pronto: `npm run validar:real`, `npm run qualificar:real`, motor local (`/inferir`) | Conectar o PC (Claude app aberto, PC ligado) ou rodar localmente com **uma** chave gratuita (GROQ/OpenRouter/NVIDIA/Gemini) ou Ollama com um modelo baixado |
| Motor no caminho do chat com fallback explícito | concluído (local) | `tests/chatmotor.test.ts`; E2E com motor Python real pareando | — |
| Autenticação/autorização no servidor | parcial | Acesso privado por cookie HMAC (`tests/acesso.test.ts` + servidor real: 307/401/200). Desligado por padrão | Definir `MAXIMUS_ACESSO=privado`, `MAXIMUS_DONO_TOKEN`, `MAXIMUS_SESSAO_SEGREDO` no ambiente de produção; configurar Cloudflare Access na conta |
| Remover /ADM público | concluído se inexistente | Nenhuma rota `/adm` no código (`src/app`) | — |
| Aprovação humana de ações externas | concluído (local) | Bilhetes HMAC 5 min, uso único (`tests/nucleo-aprovacao.test.ts`) | Definir `MAXIMUS_APROVACAO_SEGREDO` e `MAXIMUS_DONO_TOKEN` em produção |
| Rate limits, CSRF/origem, SSRF, validação | concluído (local) | Sonda: 173 defesas/0 falhas (proxy confiável), 40/0 (não confiável) | — |
| Backups cifrados em repouso | parcial | Backup local cifrado (Argon2id + XChaCha20/AES, sem segredos de IA/conexões) com baixar/restaurar: `tests/backup.test.ts`, E2E "backup cifrado". Sem backup **agendado** no servidor | Escolher/ativar armazenamento (R2/KV) na conta Cloudflare |
| Implantação ativa/URL oficial | bloqueado | Só prévias Vercel (projeto `maximus-virtus-honor`, nome possivelmente trocado com Virtus Honor); `maximus.maximus-app.workers.dev` não verificada | Confirmar qual implantação é a oficial e autorizar deploy |

## P1 — memória, agentes, ferramentas, integrações centrais
| Item | Estado | Evidência / causa |
|---|---|---|
| 53 agentes (ficha, permissões, supervisor, memória isolada) | concluído (local) | `tests/nucleo-agentes.test.ts`; painel "Os 53 agentes" no site |
| Delegação, dependências, concorrência, auditoria independente (Honor), verificação final | concluído (simulado nos testes) | `tests/nucleo-orquestrador.test.ts` usa provedor simulado, rotulado; **não** é inferência real |
| Qualificação 600 questões/agente (31.800) | parcial | Harness testado (`tests/nucleo-qualificacao.test.ts`); **0 agentes qualificados**; banco gerado por máquina |
| Roteador com métricas medidas | parcial | Medidas só existem após uso real; catálogo = palpite (rotulado no site) |
| Ollama / modelos locais | parcial | Código e testes com duplo; nenhuma inferência com Ollama real |
| OpenJarvis (Apache-2.0) e DSPy (MIT) | parcial | Importam e rodam em teste Python; sem motor de modelo alcançável aqui, `jarvis doctor` mostra tudo inalcançável |
| Gmail | parcial | Conector lido só em metadados (rótulos); nada enviado; sem integração no site |
| Google Calendar | bloqueado | Conector `connect_incomplete` | Concluir o login/autorização do conector Google Calendar |
| Composio | bloqueado | Não existe conector Composio disponível nesta sessão | Adicionar o conector Composio ao ambiente |
| Cloudflare / Vercel (MCPs) | parcial | Vercel: só leitura de prévias/uso (gateway vazio, nenhum crédito gasto); Cloudflare: nenhum recurso criado (sem autorização) |

## P2 — Biblioteca, Vibe Coder, voz, automações, Imperium, educação
| Item | Estado | Evidência / causa |
|---|---|---|
| Biblioteca/Documentos: TXT, MD, PDF, DOCX, EPUB, **imagens por OCR** | concluído (local) | `tests/docsformatos.test.ts`; OCR tesseract.js (Apache-2.0) servido de /ocr, sem CDN, E2E "OCR" passa (zero requisições externas); página/capítulo citados, anotações e marcadores. Corrigido bug: DOCX/EPUB importados não apareciam na lista. OCR de PDF escaneado (até 20 páginas sem texto por arquivo; E2E com PDF real só de imagem passa). Falta: compactados |
| Cowork (salas, tarefas, decisões, importação como dado) | parcial | `tests/cowork.test.ts`; agentes não respondem na sala (inferência) |
| Voz: pt/en/es (microfone escolhido; fala por idioma detectado) | parcial | `tests/idiomavoz.test.ts`, `tests/interromperFala.test.ts`: o Max cala quando você começa a ditar ou envia outra mensagem. Falta: duas vias de baixa latência, escolha de gênero (o navegador não informa de forma confiável) |
| Rotinas automáticas dos agentes | parcial | Rotinas locais (relatório do dia/lembrete, dias, limite diário, deduplicação, pausa/exclusão): `tests/rotinas.test.ts`, E2E. Só rodam com o navegador aberto; em segundo plano exige executor (Cloudflare Cron/Queues) | Autorizar/criar o executor na conta Cloudflare |
| Imperium (estratégia, funil, CRM) | parcial | Painel Imperium existe; sem dados de mercado reais (não inventados) |
| Educação e laboratórios 2D/3D | parcial | Lab, Aula, Atlas (agora 11 modelos: + etileno e acetileno) e professor 3D na aula. Validação automática por conta própria: valência de todas as moléculas, V−A+F=2 dos sólidos de Platão, T²/a³≈1 de Kepler, ângulos/distâncias medidos nas coordenadas. Revisão por professor humano continua pendente |
| Controle do computador pelo Max (escopo, aprovação por ação, PARAR, auditoria) | concluído (local) | `tests/test_motor.py::TestComputador` (9) + E2E; ver `relatorios/PLANO.md`. Precisa do PC do dono para uso real |
| Widgets do painel inicial | concluído (local) | E2E: dados reais ou "sem medição", 3 tamanhos |
| Vibe Coder / CodeGraph | parcial | Análise estrutural léxica no navegador (grafo de imports, impacto, testes afetados, ciclos, órfãos): `tests/analisecodigo.test.ts` (7), E2E. Limite: não resolve alias além de @/ nem chamadas entre funções; CodeGraph/Graphify não integrados ao produto |
| Avaliação de frameworks de agentes (CrewAI, LangGraph…) | concluído (análise) | `relatorios/AVALIACAO-FRAMEWORKS-AGENTES.md`: nenhum adotado (redundância/segurança), com critérios para reabrir. É análise de arquitetura, sem benchmark |

## P3–P4 — experiência, desempenho, refinamentos
| Item | Estado | Evidência |
|---|---|---|
| Acessibilidade (axe) e responsividade 3 resoluções | concluído (local) | E2E Playwright: 12 testes |
| Desempenho/carga/recuperação | parcial | `scripts/carga.mjs`, medido em `relatorios/carga-2026-12-17.json`: GET / ~161/s (1 conc.) a ~242/s (32 conc.), p95 154 ms, tudo 200; limitador de /api/chat devolveu 429 após 20 (uma máquina, não é capacidade de produção) |
| Meta 64 GiB de RAM / 240 GB | bloqueado | Sem provisionamento comprovado; recursos de nós distintos não somam RAM; nada contado |
| Importar conversas de ChatGPT/Claude/Gemini | parcial | Importação em salas Cowork (JSON/texto) |

## Verificação desta rodada
`npx vitest run`, `npx tsc --noEmit`, `next build`, `npm run e2e` (12), `security:probe` (173/0 e 40/0), `tests/test_motor.py` (23). Pendências abertas listadas acima; nenhum item foi declarado funcional sem teste.


## Diretriz mestra (2026-12-17)
| Item | Status | Evidência / causa |
|---|---|---|
| Matriz dos repositórios | parcial | `relatorios/REPOSITORIOS.md`: 19 citados avaliados. ~60 restantes não enumeráveis daqui: Borges precisa colar a lista de URLs |
| Computer Use: tela, mouse, teclado | parcial (local, backend simulado nos testes) | `TestTela` (6) com tela falsa; real exige `pip install pyautogui pillow` no PC e `"tela": true` no arquivo do motor. Nunca exercitado numa tela real |
| Skills nativas executáveis | concluído (local) | `tests/skills.test.ts` (9), E2E "skills nativas"; `gerar_imagem` indisponível por falta de gerador local |
| Cérebro (notas, backlinks, grafo, busca híbrida) | concluído (local) | `tests/notasCerebro.test.ts` (6), E2E "cérebro conectado". Embeddings neurais da Biblioteca ainda separados desta busca |
| Geração de imagens (ComfyUI/InvokeAI) | bloqueado | Precisa GPU e modelos no PC |
| Design premium (Motion, Theatre, React Bits) | pendente | Motion/Tailwind conflitam com a CSP atual; ver REPOSITORIOS.md |
| Evolução 24 h dos agentes (Vulcanus) | pendente | Exige executor persistente (Cloudflare Cron/Queues) |

## Diretriz dos 79 repositórios (2026-12-17)
| Item | Status | Evidência / causa |
|---|---|---|
| Auditoria dos 79 | concluído | `relatorios/REPOSITORIOS.md`: 10 operacionais, 4 parciais, 57 ainda não integrados. 8 repositórios não localizados no caminho esperado |
| Autonomia persistente (fila, checkpoint, retomada, aprovação, com o site fechado) | concluído (local) | `TestTarefas` (7 testes, inclui reinício e trabalhador em segundo plano), E2E "tarefas persistentes". Só roda enquanto o motor e o PC estiverem ligados; 24 h sem o PC exige executor Cloudflare autorizado |
| Computador virtual na nuvem e navegador próprio com várias abas | bloqueado | Exige infraestrutura de execução isolada (paga ou Cloudflare Browser Rendering/Containers a autorizar) |
| Modelo principal GPT-OSS 120B/20B | bloqueado | Nunca medido: sem GPU/RAM conhecida e provedores inacessíveis daqui; rodada no PC em andamento |
| Muse | identificado | Meta Muse (agente) + Muse Spark (API paga): ver REPOSITORIOS.md |

## Medições reais no PC do Borges (2026-12-17)
Fonte: sessão do PC (relatório completo em `relatorios/real-2026-12-17.md`, 9 commits só no PC até o Borges rodar o `git push`). Números abaixo vieram do relato da sessão; o arquivo do relatório ainda não está neste repositório.
| Item | Status | Medido |
|---|---|---|
| Hardware | medido | i5-5200U, 2 núcleos, 7,9 GB RAM, sem GPU dedicada, 325 GB livres |
| GPT-OSS 20B/120B | **reprovado neste PC** | Não cabe (20B pede ≥16 GB livres; 120B muito mais). Só em outro computador ou provedor |
| Velocidade de inferência local | medido | 2,3 a 4,5 tokens/s (5 modelos) |
| Qualificação (amostra de 20) | **reprovado** | phi4-mini 11/20, qwen2.5 3B 9/20, llama3.2 3B 8/20, qwen3 4B 2/20. Critério é 199/200 por rodada: nenhum agente qualificado |
| Pedido complexo multiagente | parcial | 41 min, 7 chamadas, Honor aprovou, resposta genérica (sem preço/cronograma) |
| Tarefas persistentes | concluído (no PC) | Rodou sem o site, sobreviveu a reinício do motor, concluiu após aprovação. 2 correções feitas no PC aguardam push |
| Computer Use em tela real | concluído (no PC) | Digitou e salvou no Bloco de Notas pela interface, com aprovação por ação; "tela" voltou a ficar desligada |
| Voz (Piper, Whisper.cpp) | **falhou** | Piper: "aɪ is not a single codepoint" (voz pt_BR mais nova que o programa); sem áudio, sem transcrição; cópia compatível da config ainda não testada |
