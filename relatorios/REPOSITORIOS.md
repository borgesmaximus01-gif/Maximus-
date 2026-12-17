# Matriz de repositórios e tecnologias (diretriz mestra, 2026-12-17)

Método: `git clone --depth 1` de cada repositório em pasta temporária fora do projeto, leitura de LICENSE e data do último commit (leitura em 2026-12-17). Nada foi instalado por `npx`. "Integrado" significa que há código do Maximus que usa a tecnologia ou implementa o recurso, com teste.

**Bloqueio real do item 1:** o pedido fala em ~80 repositórios, mas esta sessão só enxerga 2 do GitHub de Borges (`Maximus-` e `Maximus`, privado) e o acesso às estrelas/lista da conta é negado pelo ambiente. Não consigo enumerar os outros ~60. **Ação mínima só do Borges:** colar aqui a lista de URLs (ou me dar acesso de leitura a eles). A matriz abaixo cobre os 19 citados na diretriz mais os da avaliação anterior (`/mnt/project-files/avaliacao-referencias/AVALIACAO-REFERENCIAS.md`).

| Repositório | Licença | Último commit | Decisão | Onde entrou / por quê |
|---|---|---|---|---|
| mrdoob/three.js | MIT | 2026-12-17 | **Integrado** (já estava) | `three` no `package.json`; cenas 3D, memória neural |
| pmndrs/react-three-fiber | MIT | 2026-12-04 | **Integrado** (já estava) | `@react-three/fiber` |
| pmndrs/drei | MIT | 2026-12-03 | **Integrado** (já estava) | `@react-three/drei` |
| open-jarvis/OpenJarvis (o URL `stanford-oval/OpenJarvis` da diretriz não existe) | Apache-2.0 | n/d | **Integrado** | motor local `/openjarvis/perguntar`, testes `tests/test_motor.py` |
| vercel/ai (AI SDK) | Apache-2.0 | 2026-12-17 | **Referência** | O site usa streaming SSE próprio (`/api/chat/stream`); trocar por AI SDK não traz capacidade nova hoje e aumenta dependências |
| obsidianmd/obsidian-api | licença permissiva (Dynalist) | 2026-12-02 | **Adaptado (conceito)** | Modelo de notas, propriedades (frontmatter), links e backlinks reescrito em `src/lib/notasCerebro.ts`; nenhum código copiado. A API só serve a plugins dentro do Obsidian |
| obsidianmd/obsidian-sample-plugin | ISC | 2026-12-17 | **Referência** | Estrutura de plugin; o Maximus exporta cofre `.md` compatível (`src/lib/obsidian/cofre.ts`) |
| browser-use/browser-use | MIT | 2026-12-16 | **Candidato (não integrado)** | Biblioteca Python que precisa de um modelo com visão; entra no motor só quando houver modelo local adequado no PC |
| browserbase/stagehand | MIT | 2026-12-17 | **Candidato (não integrado)** | Camada sobre Playwright; mesmo requisito de modelo. Playwright já roda nos testes E2E |
| OpenInterpreter/open-interpreter | Apache-2.0 | 2026-12-14 | **Referência** | Executa código sem escopo fechado; o Maximus faz o oposto de propósito (lista de comandos + aprovação por ação, `motor/maximus_motor.py`) |
| bytedance/UI-TARS-desktop | Apache-2.0 | 2026-10-09 | **Adaptado (arquitetura)** | Ciclo "captura → decide → age" implementado no motor com `pyautogui`: `tela_ver/clicar/digitar/tecla/rolar`, com aprovação por ação, lista de teclas, PARAR e auditoria (`TestTela`, 6 testes). O modelo UI-TARS em si exige GPU: não integrado |
| Skyvern-AI/skyvern | **AGPL-3.0** | 2026-12-17 | **Descartado como código** | Copyleft de rede: não embutir. Só referência de fluxo |
| comfyanonymous/ComfyUI | **GPL-3.0** | 2026-12-17 | **Serviço externo, não ligado** | Só como programa separado no PC chamado por HTTP local, sem copiar código. Skill `gerar_imagem` existe e diz "indisponível" até haver gerador local (precisa GPU e modelos baixados) |
| invoke-ai/InvokeAI | Apache-2.0 | 2026-12-17 | **Serviço externo, não ligado** | Mesmo caso do ComfyUI |
| DavidHDev/react-bits | MIT + Commons Clause | 2026-12-17 | **Referência** | Commons Clause proíbe revender o software; uso pessoal é permitido, mas não copiei código. Padrões de animação reescritos em CSS próprio |
| aceternity/aceternity-ui | n/d | n/d | **Não localizado** | Nenhum dos endereços testados (`aceternity/aceternity-ui`, `aceternity/ui`) abre; pedir o URL correto |
| magicuidesign/magicui | MIT | 2026-12-15 | **Referência** | Exige Tailwind + shadcn; o Maximus usa CSS próprio com CSP sem `style=""` |
| shadcn-ui/ui | MIT | 2026-12-17 | **Referência** | Idem (Tailwind) |
| motiondivision/motion | MIT | 2026-12-15 | **Avaliado, não adicionado** | O componente React injeta `style=""`, bloqueado pela CSP (`style-src-attr 'none'`); animações usam CSS/WAAPI. Reavaliar só a função `animate()` vanilla |
| theatre-js/theatre | Apache-2.0 | **2024-04-11** | **Descartado** | Sem manutenção há mais de 2 anos |
| Itens da avaliação anterior (affectui, boardui, bencho, context-mode, security-audit-skill, LangBot, worldmonitor AGPL, khazix-skills, …) | ver o arquivo | 2026-11/12 | ver o arquivo | `tool-call-card` já copiado (MIT); worldmonitor descartado (AGPL) |

## MUSE
Pelas fontes encontradas, "Muse" é o agente pessoal da Meta, lançado em 2026-09-08 nos EUA: roda num computador virtual na nuvem, com navegador próprio, e pede aprovação antes de ações sensíveis ([Fox Business](https://www.foxbusiness.com/technology/meta-introduces-muse-personal-ai-agent-can-send-emails-book-travel), [The Rundown](https://www.therundown.ai/news/meta-muse-personal-ai-agent)). É produto fechado, sem repositório para integrar. Existem outros projetos com o mesmo nome (um artigo acadêmico de agente autoevolutivo, [arXiv 2510.08002](https://arxiv.org/html/2510.08002v1), e uma ferramenta de memória MIT). **Preciso que Borges confirme qual deles quis dizer.** O que o Maximus já copia do padrão da Meta: aprovação antes de ação sensível e indicador de atividade.
