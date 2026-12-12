# Avaliação de repositórios, componentes de design e catálogos de skills

Data da consulta: 2026-12-11/12. Método: clone raso (`git clone --depth 1`) de cada repositório numa pasta temporária fora do Maximus, leitura de LICENSE, README, `package.json` e da estrutura. Nada foi instalado por `npx`; o único código trazido para o Maximus está listado na seção 3.

**O que não deu para verificar:** os sites `boardui.com`, `affectui.com`, `bencho.dev`, `horizonx.so`, `inspora.design`, `60fps.design`, `land-book.com`, `saaspo.com`, `footer.design` e `skills.sh` não estão liberados na rede desta sessão (ou não foram acessados). Para esses, só vale o que está nos repositórios. O que for "item Pro" no site não aparece nos repositórios gratuitos, e o ranking de tendências do GitHub não foi reconsultado (usei a lista do prompt).

Decisões usadas: **instalar agora**, **testar isolado**, **referência**, **não usar**, **não identificado**.

## 1. Design e interface

| Candidato | Motivo / o que é | Licença | Atividade (último commit) | Comando (do README, não executado) | Decisão |
|---|---|---|---|---|---|
| `flohoeller/affectui` | 75 itens gratuitos em React 19, cada um num único `.tsx` com estilos embutidos (sem Tailwind), tema por variáveis `--aui-*`. Tem `tool-call-card`, `thinking-loader`, `decision-inbox`, `progress-tracker`, `change-summary`. Compatível com a stack do Maximus (React 19, CSS próprio). | MIT (© Florian Höller) | 2026-12-11 | `npx shadcn@latest add https://www.affectui.com/r/tool-call-card.json` | **Instalar agora**: só `tool-call-card` (copiado à mão, seção 3). `decision-inbox` e `thinking-loader` ficam como próximos candidatos. Itens Pro não estão no repositório e não foram usados. |
| `BoardUI/boardui` | Design system React para interfaces de agentes (chat, agent-log, agent-thinking, data-table, 90 itens gratuitos). Depende de Tailwind v4, `react-aria-components`, `motion`, `@remixicon/react`, e o app de demonstração usa `ai` (AI SDK). | MIT (© Mertcan Dundar Esmergul) | 2026-11-26 | `npx boardui@latest list` / `npx boardui@latest add data-table` | **Testar isolado**: o Maximus não usa Tailwind; adotar exigiria Tailwind + react-aria, o que é uma decisão de arquitetura, não de um componente. Bom para uma tabela de dados futura (Imperium/CRM). Não usar `add --all`. |
| `cabralorenzo/bencho` | 43 blocos e 30 sons, CSS por bloco, tokens com prefixo `--bencho-`. Candidatos úteis: `context-meter`, `step-player`, `checklist`. Depende de `framer-motion` e `lucide-react`. | MIT (© Lorenzo Cabra); `THIRD_PARTY.md` cita cuelume (MIT) | 2026-11-26 | `npx shadcn@latest add https://bencho.dev/r/like.json` | **Testar isolado**: nenhum bloco resolve uma tela real hoje; a maioria é microinteração decorativa. Reavaliar `context-meter` se a conversa passar a mostrar uso de contexto de verdade. |
| `horizonx-so/ai-ui-context-contract` | Checklist de 24 pontos para interfaces feitas com agentes (tokens, estados, acessibilidade, "anti-genérico"). É uma página `index.html` + README, de uma loja paga (HorizonX). | **Sem arquivo de licença** no repositório | 2026-08-24 | — | **Referência**: ler e usar como roteiro de revisão; não copiar texto nem código. |
| HorizonX (site), Inspora, 60fps, Land-book, SaaSpo, Footer.design | Galerias e lojas, não bibliotecas instaláveis. | n/a | não consultados | — | **Referência / não identificado**: não acessados nesta sessão; nada foi importado. |

## 2. Repositórios em alta (lista do prompt)

| # | Repositório | O que faz | Licença | Último commit | Decisão |
|---|---|---|---|---|---|
| 1 | `mksglu/context-mode` | Plugin local que reduz a saída de ferramentas no contexto do agente de programação. O serviço "Gateway" é separado e pago. | **Elastic 2.0** (não permite oferecer como serviço hospedado) | 2026-12-11 | **Testar isolado**, só no ambiente de desenvolvimento do Borges. Não embutir no Maximus. |
| 2 | `cloudflare/security-audit-skill` | Skill de auditoria de segurança para agentes (auditoria do repositório, revisão de mudanças em CI, fluxo profundo com subagentes). Pede confirmação antes de iniciar agentes e informa custo estimado. | MIT | 2026-12-09 | **Testar isolado**: útil como roteiro de revisão (P0 segurança). Consome a cota do plano do Claude; não substitui auditoria independente. |
| 3 | `langbot-app/LangBot` | Plataforma Python de bots/agentes ligados a mensageiros (WhatsApp etc.). Aplicação separada. | Apache-2.0 | 2026-12-12 | **Referência**. Só entra se surgir integração de mensageria que o Maximus não cubra; não roda em Workers/Vercel. |
| 4 | `koala73/worldmonitor` | Painel/API/MCP de informação global em tempo real. | **AGPL-3.0-only** | 2026-12-11 | **Não usar**: licença copyleft de rede e fora do escopo atual. |
| 5 | `KKKKhazix/khazix-skills` | Coleção de skills (escrita, análise, armazenamento etc.), em sua maioria em chinês. | MIT | 2026-12-10 | **Referência**: avaliar skill por skill; nenhuma instalada. |
| 6 | `hindsightai/hindsight` | Memória de longo prazo para agentes (API, CLI, painel). Usa PostgreSQL. | MIT | 2026-12-11 | **Referência** para o desenho de memória. Exige banco persistente, então não é grátis nem compatível com Workers sem projeto próprio. |
| 7 | `forcedotcom/sf-skills` | Skills para Salesforce. | Apache-2.0 | 2026-12-11 | **Não usar**: sem Salesforce no projeto. |
| 8 | `MiniMax-AI/minimax-code` | Agente de programação de terminal da MiniMax. `LICENSE-STATUS.md` diz que o código próprio é MIT, com exceções de terceiros. | MIT (com exceções) | 2026-12-10 | **Referência** de engenharia; sem justificativa para integrar. |
| 9 | `MervinPraison/PraisonAI` | Framework Python multiagente. | MIT | 2026-12-11 | **Referência** multiagente; Python não roda no runtime atual. |
| 10 | `DietrichGebert/ponytail` | Skill/método para o agente escrever menos código. | MIT | 2026-12-12 | **Referência** de fluxo; pode ser testada no ambiente de desenvolvimento. |
| 11 | `weave-os/router` | Proxy (Go) que escolhe o modelo por requisição para APIs Anthropic/OpenAI/Gemini; há serviço gerenciado. | Apache-2.0 | 2026-12-11 | **Testar isolado**, só para comparar com o roteador do Maximus. A economia anunciada não foi medida. Exige servidor próprio. |
| 12 | `PathOfBuildingCommunity/PathOfBuilding-PoE2` | Planejador de personagens de Path of Exile 2. | MIT | 2026-12-11 | **Não usar**: sem relação. |
| 13 | `XiaomingX/ai-money-maker-handbook` | Coletânea de textos sobre ganhar dinheiro com IA. | Apache-2.0 | 2026-12-11 | **Não usar**: não é componente técnico e não sustenta promessa de renda. |
| 14 | `zed-industries/gpui` | Framework de UI nativa em Rust. | Apache-2.0 | 2026-12-11 | **Não usar**: não serve à interface web. |
| 15 | `xtool-org/xtool` | Compilar e distribuir apps iOS fora do Xcode. | MIT | 2026-12-04 | **Não usar** até haver app iOS nativo confirmado. |

### Frameworks de agentes (seção 11 das instruções do projeto)

Licença e data lidas do arquivo LICENSE e do último commit do clone raso. Nenhum foi instalado. Todos são Python (ou Python-primeiro), então não rodam no Worker/Vercel atual do Maximus, que tem o próprio laço de agentes em TypeScript; servem como **referência** de desenho. `openai/openai-agents-python` (MIT, 2026-12-12), `ag2ai/ag2` (Apache-2.0, 2026-12-10), `crewAIInc/crewAI` (MIT, 2026-12-12), `langchain-ai/langgraph` (MIT, 2026-12-11), `google/adk-python` (Apache-2.0, 2026-12-11), `huggingface/smolagents` (Apache-2.0, 2026-12-11), `pydantic/pydantic-ai` (MIT, 2026-12-12), `agno-agi/agno` (Apache-2.0, 2026-12-11), `run-llama/llama_index` (MIT, 2026-12-02) e `FoundationAgents/MetaGPT` (MIT, **último commit 2026-01-21**, parado há quase um ano: não usar como base nova).

## 3. O que entrou no Maximus

| Arquivo | Origem | Licença | Estado |
|---|---|---|---|
| `src/components/externos/affectui/tool-call-card.tsx` | `flohoeller/affectui`, `components/tool-call-card.tsx`, sem alterar a lógica (só um cabeçalho de origem) | MIT, aviso em `LICENSE-affectui.txt` | Copiado, testado |
| `src/components/ChamadaFerramenta.tsx` | Código novo: aponta as variáveis `--aui-*` para a paleta obsidiana/dourada do Maximus, sem regra global | do Maximus | Pronto |
| `tests/chamada-ferramenta.test.ts` | Código novo: 2 testes de renderização (sucesso e erro) | do Maximus | 2 passam |

Verificação: `npx vitest run tests/chamada-ferramenta.test.ts` (2 de 2) e `npx tsc --noEmit` (sem erros), em ambiente local da sessão. **Não foi verificado visualmente no navegador nem em produção**, e a dependência é só de `react`, já presente.

**Por que o componente ainda não aparece em nenhuma tela:** a tela que ele resolve é a lista "Passos do agente" de `src/components/Agente.tsx`, que só existe na PR #8 (cada passo tem ferramenta, argumentos, resultado e ok/falha, exatamente o que o `ToolCallCard` mostra). Editar esse arquivo aqui conflitaria com a PR #8. Depois que a #8 for integrada, a troca é pequena: mapear `Passo` para `<ChamadaFerramenta name={p.ferramenta} args={p.args} result={p.resultado} status={p.ok === undefined ? "running" : p.ok ? "success" : "error"} />`. Está **planejado**, não feito.

## 4. Catálogos de skills e plugins

`skills.sh` não foi acessado (rede). O que foi lido: `anthropics/skills` (2026-12-04), `anthropics/claude-plugins-official` (2026-12-11) e o skill da Cloudflare. Todos os skills lidos de `anthropics/skills` trazem Apache-2.0 em `LICENSE.txt`, exceto `doc-coauthoring`, que não traz arquivo de licença. Antes de instalar qualquer plugin, vale a advertência do próprio README do marketplace: confira que confia no plugin.

| Item | Para que serve ao Maximus | Vale? |
|---|---|---|
| `frontend-design` (skills e plugins oficiais) | Decisões de tipografia, cor e composição sem cara de modelo genérico. Casa com a seção 3 do prompt (design). | **Sim** |
| `webapp-testing` (skills) | Testes de navegador com Playwright. Casa com a homologação. | **Sim** |
| `playwright` (external_plugins) | Controle de navegador por MCP para conferir telas desktop/celular. | **Sim** |
| `context7` (external_plugins) | Documentação atualizada de bibliotecas, útil para não errar APIs. Já está disponível nesta sessão. | **Sim** |
| `security-guidance` e `claude-security` (plugins oficiais) | Revisão de segurança assistida. O `claude-security` tem parte hospedada: confira custo e cota antes. | **Testar isolado** |
| `cloudflare/security-audit-skill` | Auditoria de segurança em fluxo de subagentes. | **Testar isolado** |
| `pr-review-toolkit`, `code-review`, `feature-dev`, `commit-commands`, `claude-md-management` | Revisão de PR e fluxo de desenvolvimento. Alguns já estão ativos nesta sessão. | Útil, sem urgência |
| `serena` (external_plugins) | Navegação semântica de código, no espírito do "CodeGraph" das instruções. | **Testar isolado** |
| `skill-creator`, `mcp-builder` | Criar skills/MCPs dos agentes (Vulcanus). | Quando necessário |
| `docx`, `pdf`, `pptx`, `xlsx` | Geração de documentos para o Imperium. | Quando necessário |
| `claude-api` | Só se o Maximus passar a chamar a API paga da Anthropic, o que a regra de custo zero impede hoje. | **Não** agora |
| `algorithmic-art`, `canvas-design`, `slack-gif-creator`, `brand-guidelines`, `theme-factory`, `internal-comms`, `web-artifacts-builder`, LSPs de outras linguagens, `terraform`, `asana`, `linear`, `discord`, `telegram`, `imessage` etc. | Sem necessidade atual identificada. | **Não** |

### Instruções para o Borges (eu não altero a instalação local dele)

No Claude Code, depois de conferir cada plugin:

```
/plugin install frontend-design@claude-plugins-official
/plugin install playwright@claude-plugins-official
/plugin install context7@claude-plugins-official
/plugin marketplace add anthropics/skills
/plugin install example-skills@anthropic-agent-skills
```

O `example-skills` instala o conjunto de exemplos de uma vez, incluindo `frontend-design` e `webapp-testing`. Se preferir instalar um só, use `Browse and install plugins` e escolha o item. As formas acima vêm dos README de `claude-plugins-official` e `anthropics/skills`; não foram executadas aqui. Para o skill da Cloudflare, o README manda entregar o próprio README ao agente e pedir a instalação.
