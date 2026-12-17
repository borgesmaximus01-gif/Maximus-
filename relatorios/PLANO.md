# Plano estruturado — o que falta, em que ordem, e como saber que está pronto

Base: `relatorios/LACUNAS.md`. Regras fixas: custo R$ 0,00; nada simulado como real; sem segredos em código/log; ações externas e destrutivas só com aprovação; local ≠ homologação ≠ produção. Estado em 2026-12-17.

## Fases (ordem de execução e dependências)
| # | Fase | Depende de | Critério de pronto | Estado |
|---|---|---|---|---|
| F0 | Núcleo do Max, 53 agentes, roteador com métricas, aprovação HMAC | — | testes de unidade/rota passando; painéis no site | **feito (local)** |
| F1 | Motor local (Ollama, OpenJarvis, DSPy), motor no caminho do chat com fallback explícito | F0 | pytest do motor; E2E com processo Python real | **feito (local)** |
| F2 | Controle do computador pelo Max (motor): escopo fechado em arquivo, ler/listar livres, escrever/executar com aprovação por ação, PARAR, auditoria, cópia .bak | F1 | 9 testes Python (escopo, link simbólico, segredo, uso único, expiração, parada, auditoria, ambiente sem chaves) + E2E (listar, aprovar, executar, parar) | **feito (local)** |
| F3 | Max controla o site: comandos em português abrem telas, alteram modo, agenda, agentes, e propõem leitura/listagem no PC | F2 | `tests/commands.test.ts`; nenhuma frase escreve/executa no PC | **feito (local)**; falta ampliar vocabulário de configurações |
| F4 | Widgets do painel inicial (tarefas, ecossistema, métricas, atalhos de agentes) com dados reais ou "sem medição" | F0 | E2E nos 3 tamanhos, sem rolagem horizontal | **feito (local)** |
| F5 | Vibe coding aplicado ao Maestro e ao fluxo de trabalho (explorar → planejar → verificação objetiva → passos pequenos → ponto de retorno) | — | método do Maestro atualizado e testado (`agentes.test.ts`) | **feito** |
| F6 | **Inferência real** e medição (modelos, roteador, 53 agentes, qualificação 31.800) | chave gratuita ou Ollama no PC do dono | relatório `validacao-real-*.json` e `qualificacao-*.json` | **bloqueado** (credencial/rede/aparelho) |
| F7 | Produção: acesso privado + Cloudflare Access, segredos, URL oficial, rollback | decisões do dono | sonda contra o site publicado com sessão anônima/expirada | **bloqueado** (conta/deploy) |
| F8 | Integrações: Google Calendar/Gmail no site (leitura), Composio | conectores autorizados | leitura real exibida; envio só com bilhete | **bloqueado** |
| F9 | Biblioteca Império (OCR de imagens, anotações, citação de página), rotinas locais, backup cifrado local, análise estrutural (Vibe Coder), teste de carga | — | testes + E2E (21/21) | **parcial**: feito em local (ver LACUNAS); faltam OCR de PDF escaneado, rotinas/backup agendados no servidor (precisam Cloudflare), voz de duas vias |

## Como o Max controla o computador (decisão de projeto)
- O escopo (pastas e comandos exatos) é escrito pelo dono em `~/.maximus-motor.json` → `"computador": {"pastas": [...], "comandos": [["python","-m","pytest"]]}`. **Não existe rota que amplie o escopo**; a IA e o site não conseguem escalar privilégio. Sem configuração, tudo é negado.
- Livre: listar e ler dentro das pastas (nunca `.env`, chaves, `.git/config`, `.npmrc`...).
- Aprovação por ação: `propor → Aprovar (clique do dono) → Executar`, uso único, 5 min. Escrever faz cópia `.bak-<hora>` (retorno). Comandos rodam sem shell, com ambiente mínimo (sem chaves de provedor), 60 s, saída limitada.
- Indicador visível (Ocioso / Aguardando aprovação / Executando / PARADO), botão **PARAR TUDO** (mata o processo, descarta pedidos, trava até Retomar) e auditoria (só metadados, nunca conteúdo).
- Desvio explícito do pedido "bilhete no servidor": o motor é local e o servidor do site não deve guardar credenciais do PC; o bilhete de ação é emitido e verificado pelo próprio motor, com o token de pareamento. Para ações do SITE (ex.: agenda, envio) continua valendo o bilhete HMAC do servidor (`/api/max/aprovar`).

## Vibe coding: o que foi estudado e aplicado (fonte: documentação oficial do Claude Code, boas práticas e custos)
1. "Dê ao agente algo que rode e volte passa/falha" → Maestro passa a definir a verificação antes de codar; este PR usa testes/E2E como porta de saída.
2. Plano antes de editar (modo de planejamento) → Maestro explora, diz o que não sabe e propõe plano curto; esta sessão publicou este plano antes de seguir.
3. Passos pequenos com teste incremental → commits pequenos; cada módulo com testes próprios.
4. Corrigir cedo e ter ponto de retorno (checkpoints) → escrita no PC cria `.bak`; PARAR imediato; PR em rascunho.
5. Permissões e sandbox → escopo fechado, comandos exatos, sem shell, sem herdar segredos.
Não aplicado ainda: análise estrutural de código (CodeGraph/Graphify) como recurso dentro do produto.

## Pedidos do dono que exigem ação dele (mínima)
1. Parear o motor no PC e rodar `npm run validar:real` / `npm run qualificar:real` com uma chave gratuita ou Ollama.
2. Escrever o bloco `"computador"` no arquivo do motor (pastas e comandos que aceita liberar).
3. Definir `MAXIMUS_ACESSO=privado`, `MAXIMUS_DONO_TOKEN`, `MAXIMUS_SESSAO_SEGREDO`, `MAXIMUS_APROVACAO_SEGREDO` na produção; configurar Cloudflare Access; confirmar o deploy oficial.
4. Concluir a autorização do Google Calendar e adicionar o conector Composio, se quiser essas integrações.

## Estado em 2026-12-17 (fim do dia)
- Feito e testado: F9 local (OCR, backup, notas, análise de repositório, rotinas), cérebro conectado, skills nativas, controle de tela (no motor e numa tela real do PC do Borges), tarefas persistentes (testes e no PC), matriz dos 79 repositórios.
- Bloqueado, dono da ação: **qualificação 199/200** (nenhum modelo que este PC roda chega perto: melhor 11/20), exige provedor gratuito com chave ou máquina maior; **push** dos 9 commits do PC; voz (reexecutar Piper com a config compatível).
- Bloqueado por infraestrutura: computador virtual na nuvem e execução 24 h com o PC desligado (Cloudflare a autorizar), geração de imagem/vídeo (GPU).

## Rodada final (2026-12-17, noite)
- Feito e testado: SymPy no motor, Pyright sobre o motor (0 erros com dependências), limite de pedidos do motor 30→120/min (bug real achado pelo E2E completo).
- Verificação: vitest 944, tsc limpo, E2E 25/25, sonda 173/0 e 40/0, pytest 49.
- Só o Borges destrava: push dos 9 commits do PC; chave de provedor gratuito só no motor do PC (qualificação 199/200); qual é o "MUSE"; teste de voz com Piper compatível; autorização do executor Cloudflare (24h com PC desligado); URLs de 8 repositórios; GPU/RAM maior para GPT-OSS 20B/120B e geração de imagem/vídeo.

## Rodada 2026-12-17 (noite): nós externos, professor 3D, Math.js
- Nós externos no motor (`relatorios/NOS-EXTERNOS.md`), chave local via `--guardar-chave` (arquivo 600 no PC), guia de 3 minutos para o Borges.
- Professor 3D (Three.js/R3F) na aula: luz de 3 pontos, materiais físicos, piscar, respiração, olhar, boca em movimento; aparência por professor. Estilizado, NÃO realismo de jogo; teste visual real por captura.
- Math.js integrado (skill `calcular_avancado`).
- Não feito por falta de viabilidade grátis/licença/rede: Transformers.js (baixa modelos do Hugging Face, host bloqueado aqui), FFmpeg.wasm (precisa de isolamento cross-origin que quebra a CSP atual), PaddleOCR (pesado; Tesseract já cobre OCR).
