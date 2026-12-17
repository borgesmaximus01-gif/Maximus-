# Matriz de repositórios e tecnologias

Auditoria de 2026-12-17 dos 79 repositórios da diretriz. Licença: primeiro arquivo LICENSE/COPYING lido em `raw.githubusercontent.com`. Versão: maior tag pela ordenação `sort -V` (**pode não ser a mais recente**; tags de monorepo e sondas aparecem). "não verificada" = o arquivo de licença não existe nesse caminho ou o caminho do repositório não foi confirmado: não afirmo licença nem existência.

Classes: **integração/operacional** = código do Maximus usa e há teste; **adaptador** = o Maximus tem equivalente próprio (a biblioteca não é usada); **candidato** = viável, ainda não ligado; **serviço externo** = só como programa separado no PC; **referência/catálogo** = lido, nada incorporado.

| # | Projeto | Repositório | Licença | Versão (tag) | Classe | Estado no Maximus | Requisito / observação |
|---|---|---|---|---|---|---|---|
| 1 | MiroFish | 666ghj/MiroFish | GNU AFFERO | v0.1.2 | referência | não integrado | AGPL-3.0: só como programa separado; simulação multiagente pesada em LLM |
| 2 | Aider | Aider-AI/aider | Apache License | v0.86.3.dev | referência | não integrado | CLI Python que edita o repositório com LLM; o Maximus já tem Maestro; candidato a rodar no PC com Ollama |
| 3 | LiteLLM | BerriAI/litellm | MIT license | __sso_probe__ | adaptador (equivalente próprio) | parcial | Roteador de provedores próprio em `src/lib/nucleo/modelos.ts`+motor; LiteLLM é proxy Python e adicionaria serviço; não instalado |
| 4 | ComfyUI | comfyanonymous/ComfyUI | GNU GENERAL PUBLIC | v0.49.2 | serviço externo | não ligado | GPL-3.0: só via HTTP local; precisa GPU e modelos; skill `gerar_imagem` diz indisponível |
| 5 | SWE-Skills-Bench | GeniusHTX/SWE-Skills-Bench | não verificada | - | referência | não integrado | Repositório não localizado neste caminho; benchmark de skills de engenharia |
| 6 | Ponytail | DietrichKurt/ponytail | não verificada | - | referência | não integrado | Repositório não localizado neste caminho |
| 7 | Edge0 | edge0-ai/edge0 | Apache License | v0.3.2 | referência | não integrado | Inferência em dispositivo limitado; sem uso hoje (Ollama cobre) |
| 8 | LM Evaluation Harness | EleutherAI/lm-evaluation-harness | MIT License | v0.5.0.dev1 | candidato de avaliação | não integrado | Rodaria no PC contra Ollama; qualificação própria `qualificar:real` cobre os agentes |
| 9 | FreshRSS | FreshRSS/FreshRSS | GNU AFFERO | 1.31.0 | referência | não integrado | AGPL-3.0, serviço PHP; o Maximus já tem notícias próprias (`src/lib/noticias.ts`) |
| 10 | Inspect AI | UKGovernmentBEIS/inspect_ai | MIT License | release/2025-11-28 | candidato de avaliação | não integrado | Python/MIT; rodar no PC com Ollama |
| 11 | Vane | ItzCrazyKns/Vane | MIT License | v1.12.2 | referência | não integrado | Resposta com fontes sobre SearXNG; o Maximus tem pesquisa com fontes própria (`research.ts`) |
| 12 | LiveBench | LiveBench/LiveBench | Apache License | v1-final | referência | não integrado | Benchmark externo; precisa de modelos reais |
| 13 | Piper | OHF-Voice/piper1-gpl | GNU GENERAL PUBLIC | v1.9.2 | candidato | não integrado | GPL: só como programa local separado; voz hoje usa a síntese do navegador (`useSpeech.ts`) |
| 14 | OpenHands | All-Hands-AI/OpenHands | MIT License | v1.54.0 | referência | não integrado | Agente de desenvolvimento em Docker; Maestro/motor cobrem o escopo com aprovação |
| 15 | PaddleOCR | PaddlePaddle/PaddleOCR | Apache License | v3.8.0 | referência | não integrado | Python/Paddle pesado; OCR em uso é Tesseract.js |
| 16 | Qwen | QwenLM/Qwen3 | não verificada | - | modelo via Ollama | operacional | qwen2.5 3B respondeu no PC do Borges (sessão do PC); família Qwen3 não medida |
| 17 | Wan2.1 | Wan-Video/Wan2.1 | Apache License | - | referência | não integrado | Vídeo exige GPU grande; fora do hardware medido até aqui |
| 18 | ECC | affaan-m/everything-claude-code | MIT License | v2.2.3 | referência | não integrado | Práticas de agentes; método de Maestro já incorporado |
| 19 | JARVIS | microsoft/JARVIS | MIT License | - | referência | não integrado | microsoft/JARVIS (HuggingGPT); arquitetura de planejar→escolher modelo→executar já existe no núcleo |
| 20 | AgentShield | affaan-m/agentshield | MIT License | v1.6.0 | candidato | não integrado | Auditoria de permissões de agentes; as permissões do Maximus são testadas em `nucleo/aprovacao` e na sonda de segurança |
| 21 | Claude Swarm | parruda/claude-swarm | não verificada | - | referência | não integrado | Repositório não localizado neste caminho |
| 22 | Agent Skills | agentskills/agentskills | Apache License | - | referência | não integrado | Especificação de skills; skills nativas próprias em `src/lib/skills.ts` |
| 23 | Claude Code | anthropics/claude-code | outra© Anthropic PBC. All rights reserve | v2.1.351 | ferramenta de desenvolvimento | operacional (fora do produto) | Licença proprietária; é o agente que constrói o Maximus, não é embutido |
| 24 | Argos Translate | argosopentech/argos-translate | MIT License | v1.11.0 | candidato | não integrado | MIT; Python offline; poderia entrar no motor |
| 25 | I Have ADHD | ihaveadhd/ihaveadhd | não verificada | - | referência | não integrado | Repositório não localizado neste caminho |
| 26 | SkillsBench | benchflow-ai/skillsbench | Apache License | v1.1 | candidato de avaliação | não integrado | Apache-2.0; avaliar skills reais depois de haver modelo forte |
| 27 | Humanizer | blader/humanizer | MIT License | v5.0.0 | referência | não integrado | Revisão de texto por prompt; estilo de resposta já definido em `modes.ts` |
| 28 | Blender | blender/blender | GNU General Public | v5.3.1 | serviço externo | não ligado | GPL; só como programa do PC chamado por script, com aprovação |
| 29 | Browser Use | browser-use/browser-use | MIT License | 1.0.12 | candidato | não integrado | MIT; precisa de modelo com visão; Playwright já roda no projeto |
| 30 | OASIS | camel-ai/oasis | Apache License | v0.2.6 | referência | não integrado | Simulação social de agentes; exige muito LLM |
| 31 | Cloudflare Agents | cloudflare/agents | MIT License | @cloudflare/worker-bundler@0.2.8 | candidato de infraestrutura | não integrado | Executor persistente na Cloudflare: depende de autorização/conta |
| 32 | Cloudflare Workers SDK | cloudflare/workers-sdk | não verificada | @vite-plugin-cloudflare/playground@1.0.0 | candidato de infraestrutura | não integrado | Wrangler; deploy depende de autorização |
| 33 | CrewAI | crewAIInc/crewAI | Permission is hereby granted | v1.10.0.1 | referência | não integrado | Python; o Max já delega a 53 agentes em TypeScript |
| 34 | FFmpeg.wasm | ffmpegwasm/ffmpeg.wasm | MIT License | @ffmpeg/ffmpeg@v0.12.2 | candidato | não integrado | MIT; áudio/vídeo no navegador; bundle grande, precisa SharedArrayBuffer (COOP/COEP) que a CSP atual não ativa |
| 35 | llama.cpp | ggml-org/llama.cpp | MIT License | v1.2.0 | via Ollama | operacional (indireto) | Ollama usa llama.cpp por baixo; não chamado diretamente |
| 36 | Whisper.cpp | ggml-org/whisper.cpp | MIT License | v1.9.6 | candidato | não integrado | MIT; transcrição local no PC; hoje só o reconhecimento de fala do navegador |
| 37 | Spec Kit | github/spec-kit | MIT License | v1.5.1 | referência | não integrado | Fluxo de especificação; Maestro já exige plano e verificação |
| 38 | Godot | godotengine/godot | Permission is hereby granted | 4.8-stable | referência | não integrado | Motor de jogo; fora do escopo atual (3D usa Three.js) |
| 39 | OR-Tools | google/or-tools | Apache License | v2016-06 | candidato | não integrado | Python/C++; otimização de agenda poderia rodar no motor |
| 40 | LightEval | huggingface/lighteval | MIT License | v0.13.0 | candidato de avaliação | não integrado | MIT; mesma classe do Harness |
| 41 | Transformers.js | huggingface/transformers.js | Apache License | 4.3.2 | candidato | não integrado | Apache-2.0; embeddings no navegador; hoje usa embeddings treinados no próprio site (`neural/embeddings.ts`) e web-llm |
| 42 | RAGFlow | infiniflow/ragflow | Apache License | v1.1.0 | referência | não integrado | Serviço pesado (Docker); RAG próprio em `neural/memoria.ts` + busca híbrida em `notasCerebro.ts` |
| 43 | Math.js | josdejong/mathjs | Apache License | v15.3.0 | integrado | operacional local | mathjs 15.3.0 fixado, carregado sob demanda em `src/lib/matematicaAvancada.ts` e ligado à skill `calcular_avancado` (unidades, matrizes, trigonometria, complexos, estatística); funções import/createUnit/evaluate/parse/simplify desligadas; 6 testes vitest + 1 de skill + E2E no navegador real com CSP, sem erro de console |
| 44 | Kiwix | kiwix/kiwix-tools | GNU GENERAL PUBLIC | r0.1 | referência | não integrado | GPL; conteúdo offline grande |
| 45 | LangGraph | langchain-ai/langgraph | MIT License | v0.0.8 | adaptador (conceito) | parcial | Fila com checkpoints e retomada implementada em `motor` (tarefas persistentes), sem usar a biblioteca |
| 46 | LiveKit Agents | livekit/agents | Apache License | topher/markdown-docs@1.4.4 | referência | não integrado | Voz em tempo real exige servidor LiveKit |
| 47 | RouteLLM | lm-sys/RouteLLM | Apache License | - | adaptador (equivalente próprio) | operacional | Roteador por complexidade e métricas reais: `nucleo/selecao.ts`, `neural/roteador.ts`; a biblioteca não é usada |
| 48 | Mem0 | mem0ai/mem0 | Apache License | vercel-ai-v3.0.3 | adaptador (equivalente próprio) | parcial | Memória por agente (`nucleo/memoriaAgente.ts`) e cérebro de notas; Mem0 não usado |
| 49 | LLMLingua | microsoft/LLMLingua | MIT License | v0.2.2 | adaptador (equivalente simples) | parcial | `nucleo/compactar.ts` compacta histórico sem modelo; LLMLingua exige modelo |
| 50 | MarkItDown | microsoft/markitdown | MIT License | v0.1.10 | adaptador (equivalente próprio) | operacional | DOCX/EPUB/PDF/imagem para texto em `docsFormatos.ts`/`docs.ts`; a biblioteca Python não é usada |
| 51 | Playwright | microsoft/playwright | Apache License | v1.66.0 | integração | operacional | Suíte E2E (24 testes) e a11y |
| 52 | Pyright | microsoft/pyright | não verificada | 2019.03.23 | integrado (ferramenta de desenvolvimento) | operacional local | Pyright 1.1.414 rodado sobre `motor/maximus_motor.py` com o venv: 19 erros no 1º passe (7 reais de tipo/None corrigidos; 12 eram imports opcionais sem pacote no ambiente) → 0 erros com openjarvis/dspy/sympy instalados; não há passo de CI para isso ainda |
| 53 | Motion Canvas | motion-canvas/motion-canvas | MIT License | v3.18.0-alpha.0 | referência | não integrado | Vídeo por código; fora do escopo |
| 54 | Three.js | mrdoob/three.js | MIT License | r187 | integração | operacional | Cenas 3D e memória neural |
| 55 | Karpathy Skills | forrestchang/andrej-karpathy-skills | não verificada | - | referência | não integrado | Repositório não localizado neste caminho |
| 56 | n8n | n8n-io/n8n | outra# License  Portions of this softwar |  n8n@0.189.1 | referência | não integrado | Licença Sustainable Use (não OSI); não embutir |
| 57 | Tesseract.js | naptha/tesseract.js | Apache License | v7.0.0 | integração | operacional | OCR de imagens e PDF escaneado, E2E passam |
| 58 | Claude Octopus | nyldn/claude-octopus | MIT License | v11.36.0 | referência | não integrado | MIT; comparação multimodelo: o Conselho de IAs já compara respostas |
| 59 | Superpowers | obra/superpowers | MIT License | v7.1.0 | ferramenta de desenvolvimento | operacional (fora do produto) | Metodologia usada ao desenvolver; skills nativas do produto são outras |
| 60 | Ollama | ollama/ollama | não verificada | v0.40.23-rc4 | integração | operacional | Detecção, listagem e inferência real medida no PC do Borges (3 modelos) |
| 61 | OpenJarvis | open-jarvis/OpenJarvis | Apache License | v1.0.5.dev1457 | integração | operacional | `/openjarvis/perguntar` no motor, testado |
| 62 | Codex | openai/codex | Apache License | winget-test-rust-v0.106.0-alpha.9 | referência | não integrado | Apache-2.0; agente de terminal da OpenAI; precisa de conta |
| 63 | GPT-OSS | openai/gpt-oss | Apache License | v0.0.9 | modelo | não medido | Apache-2.0; 120B/20B nunca rodaram: sem GPU/RAM medidas e sem acesso aos provedores |
| 64 | Impeccable | pbakaus/impeccable | Apache License | skill-v4.13.19 | referência | não integrado | Metodologia de qualidade visual; usada como roteiro, não como código |
| 65 | Pipecat | pipecat-ai/pipecat | BSD | v1.18.0 | referência | não integrado | Pipeline de voz em tempo real; exige serviços de STT/TTS |
| 66 | Promptfoo | promptfoo/promptfoo | Permission is hereby granted | promptfoo-v0.119.13 | candidato de avaliação | não integrado | MIT; avaliação de prompts; harness próprio em `nucleo/qualificacao.ts` |
| 67 | Public API Lists | public-api-lists/public-api-lists | MIT License | - | catálogo | não integrado | Lista; sem código a integrar |
| 68 | Public APIs | public-apis/public-apis | MIT License | - | catálogo | não integrado | Lista; sem código a integrar |
| 69 | SciELO Articles Meta | scieloorg/articlemeta | não verificada | - | referência | não integrado | Repositório não localizado neste caminho; metadados científicos via API pública seriam um adaptador |
| 70 | SearXNG | searxng/searxng | GNU AFFERO | - | serviço externo | não integrado | AGPL; metabusca que precisaria de instância própria |
| 71 | Bolt.diy | stackblitz-labs/bolt.diy | MIT License | v1.0.3 | referência | não integrado | Construtor de apps no navegador; Maestro cobre parte |
| 72 | DSPy | stanfordnlp/dspy | MIT License | v2.4.12 | integração | operacional | `/dspy/planejar` no motor, testado |
| 73 | SymPy | sympy/sympy | outraCopyright (c) 2006-2023 SymPy Devel | sympy-1.15.0rc3 | integrado | operacional local (motor) | endpoint `/matematica/simbolica` (simplificar, derivar, integrar, resolver, expandir, fatorar) com lista de caracteres/nomes permitidos; 3 testes pytest (resultados reais do SymPy 1.14.0 + recusa de código) e 1 vitest do cliente; exige `pip install sympy` no PC |
| 74 | Context7 | upstash/context7 | MIT License | @upstash/context7-tools-ai-sdk@1.0.4 | ferramenta de desenvolvimento | operacional (fora do produto) | Conector usado para consultar documentação durante o desenvolvimento |
| 75 | Semantic Router | aurelio-labs/semantic-router | MIT License | v1.4.0 | adaptador (equivalente próprio) | operacional | Roteamento por intenção (`nucleo/intencao.ts`, `skills.ts`) sem a biblioteca |
| 76 | vLLM | vllm-project/vllm | Apache License | v0.36.0rc0 | referência | não integrado | Exige GPU; fora do hardware |
| 77 | FreeCAD | FreeCAD/FreeCAD | GNU LESSER | weekly-2026.12.16 | serviço externo | não ligado | LGPL; só como programa do PC chamado com aprovação |
| 78 | OpenHands SDK | OpenHands/software-agent-sdk | MIT License | v1.73.0 | referência | não integrado | MIT; SDK de agentes de software |
| 79 | Marlin | IST-DASLab/marlin | Apache License | - | referência | não integrado | Kernels CUDA; exige GPU NVIDIA |

## Contagem por estado

- não integrado: 57
- operacional: 10
- parcial: 4
- não ligado: 3
- operacional (fora do produto): 3
- operacional (indireto): 1
- não medido: 1


## Design, 3D e Obsidian (diretriz anterior, fora dos 79)

| Repositório | Licença | Último commit | Decisão | Onde entrou / por quê |
|---|---|---|---|---|
| pmndrs/react-three-fiber | MIT | 2026-12-04 | **Integrado** (já estava) | `@react-three/fiber` |
| pmndrs/drei | MIT | 2026-12-03 | **Integrado** (já estava) | `@react-three/drei` |
| vercel/ai (AI SDK) | Apache-2.0 | 2026-12-17 | **Referência** | O site usa streaming SSE próprio (`/api/chat/stream`); trocar por AI SDK não traz capacidade nova hoje e aumenta dependências |
| obsidianmd/obsidian-api | licença permissiva (Dynalist) | 2026-12-02 | **Adaptado (conceito)** | Modelo de notas, propriedades (frontmatter), links e backlinks reescrito em `src/lib/notasCerebro.ts`; nenhum código copiado. A API só serve a plugins dentro do Obsidian |
| obsidianmd/obsidian-sample-plugin | ISC | 2026-12-17 | **Referência** | Estrutura de plugin; o Maximus exporta cofre `.md` compatível (`src/lib/obsidian/cofre.ts`) |
| DavidHDev/react-bits | MIT + Commons Clause | 2026-12-17 | **Referência** | Commons Clause proíbe revender o software; uso pessoal é permitido, mas não copiei código. Padrões de animação reescritos em CSS próprio |
| aceternity/aceternity-ui | n/d | n/d | **Não localizado** | Nenhum dos endereços testados (`aceternity/aceternity-ui`, `aceternity/ui`) abre; pedir o URL correto |
| magicuidesign/magicui | MIT | 2026-12-15 | **Referência** | Exige Tailwind + shadcn; o Maximus usa CSS próprio com CSP sem `style=""` |
| shadcn-ui/ui | MIT | 2026-12-17 | **Referência** | Idem (Tailwind) |
| motiondivision/motion | MIT | 2026-12-15 | **Avaliado, não adicionado** | O componente React injeta `style=""`, bloqueado pela CSP (`style-src-attr 'none'`); animações usam CSS/WAAPI. Reavaliar só a função `animate()` vanilla |
| theatre-js/theatre | Apache-2.0 | **2024-04-11** | **Descartado** | Sem manutenção há mais de 2 anos |
| Itens da avaliação anterior (affectui, boardui, bencho, context-mode, security-audit-skill, LangBot, worldmonitor AGPL, khazix-skills, …) | ver o arquivo | 2026-11/12 | ver o arquivo | `tool-call-card` já copiado (MIT); worldmonitor descartado (AGPL) |

## Muse (identificação com fontes, 2026-12-17)
Todas as fontes encontradas apontam para o **Muse da Meta**, que não é o mesmo que o assistente "Meta AI": é um agente pessoal que executa tarefas em nome do usuário. Em 8 de setembro de 2026 foi lançado nos EUA (app, web e WhatsApp), com uma máquina virtual na nuvem para cada usuário e um navegador isolado que o agente controla; pede aprovação antes de ações sensíveis, como enviar e-mail ou comprar ([Fox Business](https://www.foxbusiness.com/technology/meta-introduces-muse-personal-ai-agent-can-send-emails-book-travel), [YourStory](https://yourstory.com/ai-story/meta-muse-personal-ai-agent-can-carry-out-tasks-on-users-behalf), [ALM Corp](https://almcorp.com/pt/meta-muse-complete-guide-personal-ai-agent/)). Há versão para Windows de 15 de dezembro de 2026, com controle do PC opcional (cliques, digitação, capturas) ([SQ Magazine](https://sqmagazine.co.uk/meta-muse-ai-agent-windows-pc-control/)). O modelo por trás é o Muse Spark 1.1, de API paga em prévia nos EUA ([ProPakistani](https://propakistani.pk/?p=1046490)), então **não cabe em custo R$ 0**. Os benchmarks citados são da própria Meta ([Tecnoblog](https://tecnoblog.net/noticias/meta-lanca-muse-spark-1-1-sua-ia-para-programacao/)).

Existem outros projetos com o nome (artigo acadêmico de agente autoevolutivo, [arXiv 2510.08002](https://arxiv.org/html/2510.08002v1), e uma ferramenta de memória MIT). Não achei nenhum "Muse" de controle de computador que não seja o da Meta. Se Borges se referia a outro, preciso do link.

**O que o Maximus reproduz do padrão do Muse, com teste:** aprovação por ação antes de qualquer coisa sensível, indicador de atividade e botão PARAR (`Computador` no motor), tarefas que continuam sem o site aberto e retomam de checkpoint (`Tarefas` no motor). **O que não reproduz:** computador virtual na nuvem (exigiria infraestrutura paga ou um executor Cloudflare autorizado) e o modelo Muse Spark.
