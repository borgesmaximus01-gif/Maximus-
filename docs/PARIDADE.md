# Matriz de paridade: Claude e ChatGPT x Max

Base: **só o que é público e observável** (recursos de produto, documentação oficial, comportamento visível). Não foi feita engenharia reversa de código, de prompts de sistema nem de pesos: isso seria cópia de material proprietário, e nada disso é necessário para chegar a funções equivalentes. A lista dos recursos vem do conhecimento do autor sobre os dois produtos e **não foi reconferida nos sites oficiais nesta sessão**; produtos mudam, confira antes de decidir algo importante.

Status: **Pronto** (implementado e testado), **Parcial** (existe, com limite dito), **Não viável a custo zero** (com o motivo), **Pendente** (viável, ainda não feito). Evidência: arquivo no repositório; "testes" = `npm test`.

| Função (Claude / ChatGPT) | Status no Max | Evidência e limite |
|---|---|---|
| Conversa com resposta em fluxo e raciocínio visível | Pronto | `/api/chat/stream`, `src/lib/llmstream.ts`; testado só com provedor simulado |
| Vários modelos que debatem e um juiz (comparar respostas) | Pronto | `src/lib/conselho.ts`; qualidade real não medida |
| Uso de ferramentas pelo modelo (tool use / agente) | Pronto | `src/lib/agente/motor.ts`, `tests/agente.test.ts`; testado com modelo simulado |
| Busca na web e leitura de páginas | Pronto | ferramentas `buscar_web`, `ler_pagina` (Wikipédia e leitor protegido); não é um buscador geral |
| Pesquisa profunda com fontes (Research / Deep Research) | Parcial | método "pesquisa" + dossiê em `src/lib/research.ts`; sem rastreio automático de dezenas de fontes |
| Análise de dados e cálculo | Parcial | `calcular` exato e conversão de CSV; **não executa código** (sem sandbox gratuito) |
| Análise de código, revisão, depuração, impacto | Parcial | `analisar_codigo` (aproximada), métodos de depurar/revisar/teste primeiro |
| Agente de código que edita e roda no seu PC (Claude Code) | Parcial | só leitura no agente; ações no PC passam pela ponte (`ponte/`) com confirmação no teclado |
| Anexar e ler arquivos | Parcial | texto, código, HTML, CSV, JSON; PDF só na Biblioteca (pdf.js); DOCX e OCR não |
| Imagens: entender e gerar | Parcial | `/api/imagem` (geração por provedor configurado); leitura de imagem depende do modelo escolhido |
| Vídeo | Parcial | `/api/video`, editor em `src/components/EditorVideo.tsx` |
| Voz (conversar falando) | Parcial | `JarvisVoz.tsx` usa a voz do navegador; não analisa o áudio; melhoria de voz está em outra thread |
| Memória entre conversas | Parcial | `src/lib/neural/memoria.ts` (local, no navegador); sem sincronização automática entre aparelhos sem cofre |
| Projetos / instruções personalizadas / perfil | Parcial | perfil, modos e agentes especialistas (`src/lib/agents.ts`, `modes.ts`); não há "projeto" com arquivos fixos |
| Artefatos / canvas (editar documento ao lado) | Pendente | viável (editor lateral); não feito |
| GPTs personalizados / Skills | Parcial | 8 métodos em `skills.ts` e agentes em `agents.ts`; sem criador de agentes pelo usuário |
| Conectores (Gmail, Drive, Calendar, Spotify, YouTube) | Parcial | Spotify e YouTube por OAuth em `src/lib/conexoes.ts` (precisam dos cliques de permissão do dono); Gmail e Drive pendentes |
| Tarefas agendadas (Tasks / rotinas) | Parcial | agenda e lembretes no app; execução com o app fechado **não viável a custo zero** |
| Computer use (mexer na tela) | Não viável a custo zero | exige modelo com visão e controle de tela com supervisão; a ponte cobre ações da lista |
| Código executado em sandbox (Code Interpreter) | Não viável a custo zero | sandbox de execução não tem plano gratuito confiável |
| Modo estudo / aulas | Pronto | `src/components/Aula.tsx`, `src/lib/aula.ts` (outra thread refaz o nível universitário) |
| Diário de decisões e ações | Pronto | `src/lib/agente/diario.ts`: cada execução do agente registra pedido, método, ferramentas, motivo, resultado; exporta em Markdown; só no navegador |

## Repositórios abertos adicionados
Ver `REFERENCIAS.md` (seção "Funções dos repositórios de agentes e código"). Nenhum repositório foi adicionado como dependência nesta rodada: as funções foram reimplementadas porque os projetos relevantes são Python ou exigem processos longos, e o servidor é Next.js na Vercel. Escolher mais repositórios "os melhores do GitHub" sem critério vira acúmulo; o critério usado é: licença permissiva conferida, função que falta na matriz acima, e rodar sem custo.

## Pedidos que precisam de resposta honesta
- **"Trabalhar 22 horas por dia e aprender nas 2 de descanso":** não existe infraestrutura gratuita para o Max rodar sozinho 22 h por dia (o plano gratuito da Vercel só agenda rotinas diárias e as funções têm tempo limitado; um PC ligado seria necessário). E "aprender" não muda os pesos de um modelo hospedado por terceiros. O que dá para fazer de verdade: rotina diária curta no app que consolida a memória e revisa o diário de decisões; isso é **Pendente**.
- **"Cada agente pensa individualmente":** **Pronto, com limite.** Os 27 agentes de `src/lib/agents.ts` agora têm laço próprio (`src/lib/agente/especialistas.ts`): missão no prompt, ferramentas permitidas por papel, método padrão e diário isolado. Limite: todos usam o mesmo modelo de linguagem escolhido no conselho; a individualidade vem de papel, ferramentas e memória, não de modelos diferentes por agente.
- **Diário para a rotina autônoma:** formato estável `maximus-diario-agente` versão 1 (`exportarJson`/`lerExportacao` em `diario.ts`; chave por agente no navegador). O diário vive no navegador, então uma rotina fora dele precisa receber o arquivo exportado.
