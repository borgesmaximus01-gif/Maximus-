# MAXIMUS

Inteligência pessoal no estilo JARVIS que atua como **treinador de vida**: treino, nutrição, sono, mente, finanças, carreira e hábitos em um painel com **modelos 3D** que mudam a cada modo.

## Visual

Preto, marfim e ouro, com azul royal como segunda cor de interface (botões, mensagens suas, luzes do palco) e vinho só em alertas e gravação. Os modelos 3D usam metal polido com verniz, reflexos de um ambiente procedural (sem baixar nada), sombras de contato e antialiasing com várias amostras; a resolução nunca desce abaixo de 1,25x para não serrilhar. A conversa é um registro de operações: o MAXIMUS em painel escuro com fio dourado, você em painel azul royal, e o envio é uma seta.

## Como rodar

```bash
npm install
cp .env.example .env.local   # opcional: coloque AI_GATEWAY_API_KEY para ligar a IA
npm run dev                  # http://localhost:3000
```

Sem chave, o MAXIMUS funciona com o **núcleo local** (regras, calculadoras e filtros de segurança, no servidor e no navegador). Com `AI_GATEWAY_API_KEY` (Vercel AI Gateway), as respostas passam a vir de um modelo de linguagem com a personalidade e as referências de cada modo. O modelo é configurável em `MAXIMUS_MODEL`. Para **gerar imagens** defina também `MAXIMUS_IMAGE_MODEL` e, para **gerar vídeos**, `MAXIMUS_VIDEO_MODEL` (modelos de imagem e de vídeo do seu gateway); sem ele (ou sem chave), a imagem e o Estúdio por IA respondem 503 com a explicação, e o resto do app segue igual.

## Os dez modos

| Modo | Modelo 3D | Função |
|---|---|---|
| Central | Reator arc | Briefing, prioridades, triagem de decisões |
| Treino | Corpo com varredura muscular | Planos, progressão, dor e lesão |
| Nutrição | Anéis de macros | TMB, calorias, macros, hidratação |
| Sono | Lua com órbita | Rotina da noite, insônia, energia |
| Mente | Rede neural com pulsos | Foco, ansiedade, procrastinação |
| Finanças | Pilhas de moedas | Orçamento 50/30/20, reserva, dívidas, metas |
| Carreira | Escada com farol | Plano de estudo, entrevista, transição |
| Estudos | Livro aberto + curva de revisão espaçada | Plano de estudo, prova, memorização |
| Planejador | Cronograma com linha do "hoje" | Objetivo + prazo vira plano reverso por semana, pré-mortem |
| Hábitos | Anel de 7 dias | Missões diárias, XP, sequência |

Também há **memória local** (as conversas de cada modo ficam salvas neste navegador e a IA recebe o contexto recente), **exportar/importar backup** em JSON validado, app **instalável** (PWA) e **metas** de médio prazo (o MAXIMUS usa as abertas para orientar os conselhos; concluir uma vale 30 XP), voz em português (ditado e leitura das respostas), painel de **missões** com XP/nível/sequência e **perfil** com IMC, metabolismo basal, gasto diário e água.

## Escreva e o MAXIMUS faz

A barra no pé do painel entende português: **"agende dentista amanhã às 14h por 45 minutos"**, "adicione tarefa ler 20 páginas hoje alta prioridade", "conclua dentista", "foco 25 minutos", "abra a biblioteca", "pesquise creatina", "comece a aula de sono", "chame o Rocky". Uma linha mostra o que foi entendido antes de você enviar, há **Desfazer** depois de executar, e o que não é comando vai para a conversa. O interpretador roda no navegador, sem IA e sem rede, e só reconhece frases que **começam** com um verbo de comando (para não sequestrar uma conversa normal).

- **Hoje**: agenda por dia com faixa semanal, conflitos de horário, atrasadas, "achar horário livre", prioridades, cronômetro de foco, missões e metas. O MAXIMUS recebe os próximos compromissos e a data/hora local **como dado**, nunca como instrução.
- **Aula**: sala de aula em tempo real. O professor (um dos especialistas) fala aos poucos, o quadro escreve os pontos, você responde uma pergunta por passo (com explicação), pode "levantar a mão" para tirar dúvida no chat e, no fim, agenda revisões em 1, 3 e 7 dias. Seis cursos de cinco passos. Cena 3D própria.
- **Fórmulas e código nas respostas**: `$a^2 + b^2 = c^2$`, `$$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$`, `\\(...\\)` e `\\[...\\]` viram matemática (MathML do navegador); blocos de código com linguagem ganham realce de sintaxe (JS/TS e família C, Python, shell, SQL, JSON, HTML) e botão **Copiar**. É um subconjunto de LaTeX escrito aqui (frações, raízes, potências e índices, gregas, somatório/integral, operadores comuns), **não o KaTeX**; o que não é suportado aparece como texto. Tudo é desenhado como elementos React, sem `innerHTML`.
- **Modo Jarvis (voz)**: botão ao lado do microfone, ou digite "modo voz". Tela cheia com um núcleo 3D que muda conforme o estado (ouvindo, pensando, falando). Você fala, o MAXIMUS executa comandos ("agende dentista amanhã às 14h") ou responde, fala a resposta e volta a ouvir sozinho. "Sair" ou Esc encerram. Reconhecimento e fala são do navegador (Web Speech API; no Chrome o áudio pode ir ao serviço de voz do Google, pela política do próprio navegador). Sem microfone, dá para digitar e ouvir a resposta. Os pulsos do núcleo vêm dos eventos reais de voz, não de análise do áudio.
- **Estúdio 3D**: monte uma cena escrevendo. "Crie um cubo vermelho grande à direita", "adicione 2 esferas azuis", "pinte a esfera de dourado", "mova o cubo para a esquerda", "aumente o cone", "monte uma casa", "limpe o estúdio". Seis formas, até 40 objetos, ajuste fino por cor/tamanho/posição e download em **GLB**, **OBJ** e **PNG** (render 1280×800 fora da tela). A cena é validada por schema e fica no navegador. **Por IA** (precisa de chave): "modele uma mesa de jantar" ou o campo *Pedir à IA* pede ao modelo uma cena em JSON; a resposta é tratada como não confiável (leitura tolerante, formas desconhecidas descartadas, posição/tamanho limitados, no máximo 40 objetos, IDs sempre gerados aqui). Sem chave, os comandos em português continuam funcionando.
- **Mídia** (aba própria): **editor de vídeo** no navegador (corte, velocidade, brilho/contraste/saturação, estilos como preto e branco, sépia e cinema, título, entrada e saída suaves, volume; salva quadro em PNG; exporta WebM ou MP4 conforme o navegador, regravando em tempo real), **ferramenta de áudio** (abrir ou gravar pelo microfone, forma de onda com o trecho em destaque, corte, volume, velocidade, filtros de voz/graves/agudos/telefone, ao contrário, normalizar, fades; exporta WAV) e **geração de vídeo por IA** (`/api/video`: cria a tarefa, acompanha o progresso e só entrega MP4/WebM conferido pelos bytes, até 80 MB). Editor e áudio rodam 100% no navegador, sem enviar nada. Escreva "gere um vídeo de …" ou "abra o editor de vídeo".
- **Imagem por IA**: "gere uma imagem de um farol ao amanhecer" (precisa de chave e `MAXIMUS_IMAGE_MODEL`). O servidor só devolve PNG, JPEG ou WebP conferido pelos primeiros bytes (SVG e HTML são recusados), 3 pedidos por minuto por IP; no navegador a imagem vira um `blob:` que é liberado ao fechar e **nunca é salvo** no `localStorage`. Há um filtro local mínimo de prompts; a moderação de verdade é a do provedor do modelo.
- **Especialistas**: 27 agentes (Max + 26), escolhidos por lista fechada, que mudam a missão do prompt de sistema.

## Laboratório, Pesquisa e Biblioteca

Três abas ao lado de Conversa/Missões/Perfil. Cada uma tem a **própria cena 3D** (frasco com átomo e molécula, rede de fontes com lupa, torre de livros) e troca a cor do HUD.

- **Laboratório**: instrumentos que calculam no navegador e desenham gráficos 2D em SVG. Energia e macros (rosca), 1RM e tabela de cargas, ciclos de sono, dinheiro (orçamento 50/30/20, tempo para a meta com gráfico, reserva), agenda de revisão espaçada com curva de esquecimento (**ilustrativa**, e diz isso), respiração guiada (suspiro cíclico, caixa, 4-7-8) e **Roda da Vida** (radar, salva no navegador). Vários têm o botão "pedir ao MAXIMUS", que abre o chat do modo certo com o seu resultado.
- **Pesquisa**: busca local em biblioteca, conversas salvas e metas, e **dossiê estruturado**: o MAXIMUS reformula a pergunta, separa o estabelecido do incerto, diz o nível de confiança e o que checar na fonte. **Ele não navega na internet**: com IA conectada o prompt proíbe inventar referências; sem IA, o núcleo local só estrutura a pesquisa e aponta fontes do acervo.
- **Atlas 3D** (no Laboratório): água, CO₂, metano, amônia, benzeno, DNA, Sistema Solar, sólidos de Platão e uma superfície matemática, desenhados no palco com medidas reais (ligações em ångströms, ângulos, períodos orbitais) e legenda ao apontar cada peça. Vem do laboratório do repositório `Maximus` do mesmo autor; a geometria tem testes.
- **Biblioteca**: 37 fontes reais (livros, diretrizes, estudos e métodos) com resumo, ideias-chave e "como aplicar", busca sem acento, filtros por tipo e modo e favoritos. Os resumos são pontos de partida, não substituem a fonte. Sem links, para não apontar para endereço desatualizado.
- **Clássicos e Internet Archive** (dentro da Biblioteca): 135 livros famosos em 12 áreas (literatura brasileira e mundial, filosofia, política, ciência, negócios, desenvolvimento pessoal, psicologia, saúde, espiritualidade, aventura, tecnologia). O app guarda só título, autor e ano; o botão "Procurar para ler" consulta o **Internet Archive** (`/api/books`) e abre a edição no site deles. Nenhum texto de livro é copiado ou hospedado aqui.
- **Meus documentos** (dentro da Biblioteca): importe seus próprios `.txt`, `.md` e `.pdf` (até 20 MB). Ficam só no seu navegador (IndexedDB), a busca é local, o texto é sempre exibido como texto (nunca HTML) e só vai ao MAXIMUS se você clicar em "Perguntar" num trecho. PDFs são lidos com o pdf.js (Mozilla, Apache-2.0), servido do próprio site; PDF escaneado, sem camada de texto, não funciona.

## Cérebro: redes neurais que funcionam de verdade

A aba **Cérebro** (comando: "cérebro", "rede neural", "memória") roda redes neurais escritas do zero neste projeto (`src/lib/neural/`, sem biblioteca de IA), treinadas no seu navegador enquanto você olha:

- **Rede de assuntos** (roteador): perceptron multicamada (2048 entradas por hash de palavras, 48 neurônios ReLU, 10 saídas softmax), com retropropagação escrita à mão (o teste confere os gradientes contra diferenças finitas), otimizador Adam, dropout de entrada e L2. Classifica sua frase em um dos dez modos. A aba **Redes** mostra as ativações reais, a curva de perda/validação e quais palavras pesaram (oclusão). Você pode corrigir a rede ("Ensinar") e a correção fica salva e entra no próximo treino. No chat, se a rede discordar do modo atual com confiança ≥ 60%, aparece uma sugestão discreta.
- **Memória associativa**: embeddings de palavras treinados por *skip-gram com amostragem negativa* (a ideia do word2vec), 24 dimensões, sobre o conteúdo do app, seus documentos e as páginas que você mandar ler. A busca combina similaridade de embeddings com BM25. O "pensamento" é **ativação em cascata** num grafo de conceitos (cada passo acende vizinhos e inibe os fracos), e o mapa 3D mostra exatamente isso: cada ponto é uma palavra, a posição vem de uma projeção PCA dos vetores aprendidos, as cores são grupos por k-means.
- **Aprender da internet**: `aprenda https://…` lê **uma página pública que você indicar** (servidor `/api/web`, bloqueado contra SSRF: só http/https nas portas 80/443, sem IP privado/loopback/metadados de nuvem, DNS resolvido uma vez e fixado, redirecionamentos revalidados, limites de tamanho/tempo/tipo, só texto) e "aprenda sobre X" busca na Wikipédia (`/api/web/busca`). A página vira passagens na memória (até 60 páginas, só no seu navegador) e a rede reaprende sozinha.
- **Memória no chat** (desligada por padrão): se você marcar a opção, até 3 trechos dos *seus* documentos/páginas relevantes à pergunta vão junto com ela, dentro de um bloco que o prompt marca como dado não confiável.

**Limites honestos.** Não existe "engenharia reversa" dos modelos fechados mais avançados: os pesos não são públicos. O que foi feito é implementar, do zero, ideias publicadas (retropropagação, Adam, skip-gram, BM25, ativação em cascata) e usá-las de verdade. As redes são **pequenas**: o roteador acerta cerca de 70–75% de frases que nunca viu (conjunto de validação separado, medido no teste), os embeddings têm dezenas de milhares de parâmetros, não bilhões. E o app **não lê "toda a internet"**: lê o que você manda ler, uma página por vez, mais a busca na Wikipédia. A busca na Wikipédia foi testada só contra respostas simuladas (o ambiente de desenvolvimento não alcançava a Wikipédia); a leitura de página foi testada ao vivo. Desligue a leitura da web com `MAXIMUS_WEB=0`; ajuste o limite com `MAXIMUS_RATE_WEB` (padrão 12/min por IP).

## Como o "pensamento" funciona

1. **Filtro de segurança primeiro**, sempre: risco de vida devolve acolhimento + CVV 188 / SAMU 192; tentativa de prompt injection é recusada.
2. **Extração**: peso, altura, idade e sexo são lidos do texto e viram perfil.
3. **Raciocínio em duas etapas** (herdado do CLI): com IA, o modelo escreve um rascunho, **critica o próprio rascunho** (conta, realismo, segurança, enrolação) e entrega a versão final. Se a autocrítica falhar, vale o rascunho. O prompt obriga a ler a situação, mostrar a conta, dar o próximo passo em 24 h e fazer no máximo uma pergunta. Sem IA, o núcleo local faz o equivalente com playbooks por modo.
4. Se a IA falhar ou estiver fora do ar, cai automaticamente para o núcleo local.

**Ver o raciocínio.** Com IA, a conversa chega **em fluxo** (`/api/chat/stream`, NDJSON): enquanto o MAXIMUS trabalha, o painel *Como o MAXIMUS pensou* mostra o rascunho e, se o provedor enviar, o campo de raciocínio do próprio modelo (`reasoning_content`/`reasoning`). Isso **não é o raciocínio interno completo** do modelo: é o rascunho da primeira etapa e o que o provedor expõe. A resposta final substitui o fluxo, e o painel fica guardado na mensagem (texto sempre exibido como texto). Se o fluxo falhar, o chat volta ao núcleo local, como antes.

## Segurança

Não existe site "100% seguro", e quem promete isso está errado. O que este projeto faz é reduzir a superfície de ataque e **provar** cada defesa com testes:

- **Sem banco de dados, sem login, sem cookies.** Perfil, missões e XP ficam só no `localStorage` do navegador e são revalidados com Zod ao carregar.
- **CSP com nonce por requisição** (`src/proxy.ts`): `script-src 'self' 'nonce-…' 'strict-dynamic'` e `style-src 'self' 'nonce-…'`, sem `unsafe-inline`/`unsafe-eval` e com `style-src-attr 'none'` (o app aplica estilos dinâmicos pelo CSSOM, `src/lib/estilo.ts`, e o HTML não tem nenhum `style=""`); **Trusted Types** obrigatórios (`require-trusted-types-for 'script'; trusted-types default`): `innerHTML`, `eval` e `script.src`/`Worker` de outra origem são recusados, e a única política (`default`, no `<head>`) só aceita URLs de script da mesma origem; `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`. Em dev, estilos são relaxados porque o Next injeta `<style>` próprios.
- HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy: no-referrer`, COOP/CORP, Permissions-Policy, sem `X-Powered-By`.
- **API `/api/chat`**: somente POST; JSON obrigatório; checagem de origem (CSRF) com `Origin` e `Sec-Fetch-Site`; corpo limitado a 24 KB mesmo em chunked; schema Zod estrito (rejeita campos extras e `__proto__`); o cliente **não pode** enviar papel `system`; limpeza de caracteres de controle e bidi; limite de taxa por IP e global; erros genéricos, sem stack. Os cabeçalhos de IP (`x-real-ip`, `x-forwarded-for`) só são confiáveis atrás de proxy que os reescreve (Vercel, ou `MAXIMUS_TRUST_PROXY=1`); sem isso são ignorados, então forjá-los não burla o limite.
- **Dados locais validados:** estado, conversas e backups importados passam por Zod estrito; dado adulterado é descartado, nunca executado.
- **Resiliência:** sem WebGL o 3D cai num aviso e o chat segue funcionando; páginas 404 e de erro têm o estilo do app.
- **Chave de API só no servidor** (nunca `NEXT_PUBLIC_`). O endpoint do modelo vem só de variável de ambiente (sem SSRF por entrada do usuário).
- **Respostas renderizadas sem `dangerouslySetInnerHTML`**: um renderizador de markdown próprio só gera elementos React.
- Dependências: `npm audit` sem vulnerabilidades no momento.

### Como testar

```bash
npm test                                   # 310 testes (cálculos, comandos, Estúdio 3D, modo voz, documentos, laboratório, biblioteca, pesquisa, redes neurais, leitor da web, validação, rate limit, CSRF, caminho do LLM com fallback)
npm run typecheck
npm run build && MAXIMUS_TRUST_PROXY=1 npm start   # em um terminal
npm run security:probe -- http://localhost:3000     # em outro: 147 verificações reais contra o servidor
# e, sem a variável, prova que cabeçalhos de IP forjados não burlam o limite:
npm start   # outro terminal / porta
npm run security:probe -- http://localhost:3000 --untrusted   # verificações com cabeçalhos de IP forjados
npm run security:audit
```

A sonda (`scripts/security-probe.mjs`) verifica as três rotas de IA (`/api/chat`, `/api/chat/stream`, `/api/estudio`, `/api/imagem`, `/api/video`, e o leitor `/api/web`: método, origem, tipo, tamanho, schema, taxa), cabeçalhos, unicidade do nonce, CSRF, métodos, corpo gigante, prototype pollution, XSS, SQLi, injeção de prompt, path traversal, vazamento de erros e rate limit.

### Limitações conhecidas (leia antes de publicar)

- Em desenvolvimento (`next dev`) a CSP de estilos é relaxada, porque o Next injeta `<style>` e atributos próprios. A CSP estrita vale em produção (`next build && next start`), que é o que a sonda e os testes de navegador usam.
- O único `dangerouslySetInnerHTML` do projeto é o script fixo da política de Trusted Types em `src/app/layout.tsx` (texto constante, com nonce). O conteúdo de usuário e de IA nunca passa por ele.
- Trusted Types: só testado no Chromium. Navegadores sem suporte ignoram a diretiva (as demais defesas continuam valendo).
- O rate limit é **em memória, por instância**. Em produção na Vercel, ative também o **Vercel Firewall / WAF** (rate limiting e BotID) para um limite global real. Na Vercel o IP vem de cabeçalhos definidos pela plataforma; fora dela, ponha um proxy confiável na frente e defina `MAXIMUS_TRUST_PROXY=1`.
- **Nada do caminho com IA foi testado contra um provedor real** (não havia chave nesta sessão): conversa, fluxo, Estúdio por IA, imagem e vídeo foram testados contra um servidor falso compatível com a API da OpenAI. Os nomes dos campos de raciocínio dos provedores e o formato exato dos endpoints de imagem (`POST {base}/images/generations` com `b64_json`) e de vídeo (`POST {base}/videos`, `GET {base}/videos/{id}` e `/content`) do gateway seguem a convenção da OpenAI e **não foram confirmados** na documentação do gateway; se o seu provedor divergir, ajuste `src/lib/llmstream.ts` ou `src/app/api/imagem/route.ts`.
- O texto das conversas é enviado ao servidor (e ao provedor de IA, se configurado). Não digite dados sensíveis.
- O conteúdo é educativo. Não substitui médico, nutricionista, psicólogo ou consultor financeiro.

## CLI Máximo (Python)

Este repositório também contém o **CLI Máximo** (`maximo/`), de onde vieram os modos Estudos e Planejador, as metas e o raciocínio rascunho → autocrítica, uma versão de terminal, de custo zero, só com a biblioteca padrão do Python, memória em SQLite e Ollama opcional. Ele é independente do app web.

```bash
python -m maximo --modo fitness
python -m unittest discover tests
```

## Estrutura

```
src/proxy.ts              CSP com nonce
src/app/api/chat/route.ts API endurecida
src/lib/security.ts       schemas, limites, rate limit, CSRF
src/lib/modes.ts          modos, referências e prompt de sistema
src/lib/brain.ts          núcleo local de raciocínio
src/lib/calc.ts           TMB, macros, IMC, 1RM, orçamento, metas, sono, revisão espaçada
src/lib/library.ts        acervo da Biblioteca e busca
src/lib/research.ts       busca local e dossiê
src/lib/scenes.ts         cenas das ferramentas (hoje, aula, lab, pesquisa, biblioteca)
src/lib/commands.ts       interpretador de comandos em português
src/lib/agenda.ts         tarefas, conflitos, horário livre, semana
src/lib/aula.ts           cursos da sala de aula
src/lib/agents.ts         27 especialistas
src/lib/mdx.ts            fórmulas LaTeX -> MathML, blocos de Markdown, realce de código
src/components/Markdown.tsx, Codigo.tsx   renderização segura das respostas
src/lib/fala.ts           texto de resposta -> texto para falar (sem Markdown)
src/components/JarvisVoz.tsx, JarvisCore.tsx   modo Jarvis (voz + núcleo 3D)
src/components/Emblema.tsx   emblema (cruz com louros)
src/lib/studio.ts         cena do Estúdio 3D (formas, comandos, limites)
src/lib/estudioia.ts      Estúdio por IA: prompt e leitura tolerante da cena
src/lib/imagem.ts         imagem por IA: filtro de prompt e checagem de PNG/JPEG/WebP
src/lib/audio.ts, audioproc.ts, video.ts   limites, WAV, filtros e formatos do editor de mídia
src/lib/videoia.ts        vídeo por IA: id seguro, estados, filtro de prompt
src/components/Midia.tsx, EditorVideo.tsx, EditorAudio.tsx, GerarVideo.tsx
src/lib/apiguard.ts, chatguard.ts   portarias compartilhadas das rotas POST
src/lib/llmstream.ts, chatclient.ts conversa em fluxo (servidor e cliente)
src/app/api/chat/stream/, estudio/, imagem/, video/   rotas de IA
src/lib/atlas.ts          modelos científicos do Atlas 3D (dados puros)
src/lib/catalogo.ts       135 clássicos (só metadados)
src/lib/books.ts          consulta ao Internet Archive (validação, mapeamento)
src/lib/docs.ts           Meus documentos: validação, busca, IndexedDB, leitura de PDF
src/app/api/books/        busca de livros (GET, mesma origem, host fixo)
src/components/models.tsx modelos 3D procedurais (sem assets externos)
src/components/charts.tsx gráficos 2D em SVG puro (rosca, radar, linha, pirâmide)
src/components/Lab.tsx, Research.tsx, Library.tsx
src/lib/neural/           redes neurais: mlp (retropropagação, Adam), roteador, embeddings, memória, sessão
src/lib/web/, src/app/api/web/   leitor da web contra SSRF e busca na Wikipédia
src/components/Cerebro.tsx, CerebroModel.tsx   aba Cérebro e mapa 3D
tests/                    vitest
scripts/security-probe.mjs     ataques ao servidor (147 verificações)
scripts/browser-security.mjs   XSS, localStorage adulterado e celular, no navegador (Playwright)
```

## Identidade e fé

O MAXIMUS é um projeto **cristão católico**, por decisão do autor. O prompt do sistema pede respeito à fé de cada pessoa e fidelidade à doutrina da Igreja Católica quando o assunto for fé, citando a fonte (Bíblia, Catecismo) quando possível, sem impor nada e sem puxar o tema fora de contexto. O emblema (cruz latina em coroa de louros) vem do repositório do autor.

## Publicar

1. `npm i -g vercel && vercel` (ou conecte o repositório no painel da Vercel).
2. Em *Settings → Environment Variables*, adicione `AI_GATEWAY_API_KEY` (e, se quiser, `MAXIMUS_MODEL`).
3. Ative o **Vercel Firewall** com rate limiting para `/api/chat`, que dá o limite global que o contador em memória não dá.
4. O workflow `.github/workflows/ci.yml` roda tipos, testes, auditoria, build e a sonda de segurança a cada push.
