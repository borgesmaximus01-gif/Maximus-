# MAXIMUS

Inteligência pessoal no estilo JARVIS que atua como **treinador de vida**: treino, nutrição, sono, mente, fé, estudos, finanças, carreira e rotina em um painel com **modelos 3D** que mudam a cada modo, uma **torre de agentes** que trabalha por você e um **modo câmera** que lê a sua mão. O fundo da Central é uma ilha flutuante em pixel art (voxels), com cruz de ouro, cachoeira, luas e cristais.

## Visual

Preto profundo e ouro envelhecido, sem azul; vinho só em alertas e gravação. Títulos em Cormorant Garamond e texto em Jost leve. À esquerda, **um menu só**, com poucos itens à vista e muita coisa dentro: **Central**, os quatro pilares (**I Mente, II Espiritualidade, III Saúde** com treino, nutrição e sono, **IV Prosperidade** com finanças e carreira) e quatro grupos de ferramentas (**Rotina**: hoje, hábitos, planejamento; **Aprendizado**: aula, estudos, biblioteca, pesquisa, criptografia; **Império**: sede e agentes, conexões; **Oficina**: estúdio 3D, mídia, câmera, laboratório, cérebro). À direita, o console tem só três abas: **Conversa**, a ferramenta aberta e **Perfil**. Os botões de voz, ditado e enviar são esferas de metal com brilho e soltam faíscas ao toque. Sem cantoneiras nem losangos de "interface de IA"; só um grão leve de filme no fundo. Os modelos 3D usam metal polido com verniz, reflexos de um ambiente procedural, sombras de contato e antialiasing.

## Como rodar

```bash
npm install
cp .env.example .env.local   # opcional: coloque AI_GATEWAY_API_KEY para ligar a IA
npm run dev                  # http://localhost:3000
```

Sem chave, o MAXIMUS funciona com o **núcleo local** (regras, calculadoras e filtros de segurança, no servidor e no navegador). Com `AI_GATEWAY_API_KEY` (Vercel AI Gateway), as respostas passam a vir de um modelo de linguagem com a personalidade e as referências de cada modo. O modelo é configurável em `MAXIMUS_MODEL`. Para **gerar imagens** defina também `MAXIMUS_IMAGE_MODEL` e, para **gerar vídeos**, `MAXIMUS_VIDEO_MODEL` (modelos de imagem e de vídeo do seu gateway); sem ele (ou sem chave), a imagem e o Estúdio por IA respondem 503 com a explicação, e o resto do app segue igual.

## Os onze modos, no menu

| Onde | Modo | Modelo 3D | Função |
|---|---|---|---|
| Central | Central | Reator | Relatório do dia, prioridades, triagem de decisões |
| I | Mente | Rede neural com pulsos | Foco, ansiedade, procrastinação |
| II | Espiritualidade | Rosácea, cruz de luz e velas | Oração, exame de consciência, código de honra |
| III Saúde | Treino | Corpo com varredura muscular | Planos, progressão, dor e lesão |
| III Saúde | Nutrição | Anéis de macros | TMB, calorias, macros, hidratação |
| III Saúde | Sono | Lua com órbita | Rotina da noite, insônia, energia |
| IV Prosperidade | Finanças | Pilhas de moedas | Orçamento 50/30/20, reserva, dívidas, metas |
| IV Prosperidade | Carreira | Escada com farol | Plano de estudo, entrevista, transição |
| Rotina | Hábitos | Anel de 7 dias | Missões diárias, XP, sequência |
| Rotina | Planejamento | Cronograma com linha do "hoje" | Objetivo + prazo vira plano reverso por semana, pré-mortem |
| Aprendizado | Estudos | Livro aberto + curva de revisão | Plano de estudo, prova, memorização |

Também há **memória local** (as conversas de cada modo ficam salvas neste navegador e a IA recebe o contexto recente), **exportar/importar backup** em JSON validado, app **instalável** (PWA) e **metas** de médio prazo (o MAXIMUS usa as abertas para orientar os conselhos; concluir uma vale 30 XP), voz em português (ditado e leitura das respostas), painel de **missões** com XP/nível/sequência e **perfil** com IMC, metabolismo basal, gasto diário e água.

## Império: a torre dos agentes

A tela **Império › Sede e agentes** (comando: "império", "torre", "agentes") mostra uma torre de vidro e ouro em corte, no meio de uma cidade com avenidas molhadas, faixas, postes, prédios iluminados e carros com farol e lanterna. Cada andar é uma área e cada mesa é um dos especialistas. Você vê quem está **trabalhando**, **relatando** ou **aguardando**; passe o mouse ou clique para destacar e "Falar com" o agente.

**Ordens.** Escolha um agente e escreva a ordem (ou, na barra: "Rocky, monte meu treino da semana", "manda o Prime planejar o concurso"). O agente fica "trabalhando" na torre e entrega o **trabalho pronto**, não um conselho: Concórdia e Virtus dão horário a tudo o que está solto hoje e protegem um bloco de foco; Prime e Invictus transformam o pedido em missão com primeiro passo, marco de 7 dias e revisão de 14; Rocky agenda três treinos em dias alternados; Aurélio, Logos e companhia montam um plano de estudo com obras do acervo; Honor audita a semana e dá veredito. Com a IA ligada, o texto vem do modelo; sem ela, do motor local com os seus dados. O que mexe na agenda só entra quando você toca em **Aplicar**.

O que eles fazem sozinhos roda no navegador, sem IA paga (`src/lib/operacao.ts`):

- **Relatórios**: briefing do dia, auditoria dos últimos 7 dias, conflitos e atrasos, tarefas sem horário, compromisso depois das 23h (rouba sono), revisão da semana aos domingos, livro sugerido pela área mais fraca da Roda da Vida, metas sem próximo passo.
- **Relatório da manhã**: na primeira abertura do dia, o MAXIMUS já chega na Central com a análise da equipe e a ordem do dia, sem você pedir.
- **Planos**: para cada meta, três planos (Firme e leve, Equilibrado, Intensivo), com o recomendado conforme a sua sequência.
- **Decisões**: propostas com **Aprovar** ou **Dispensar**; à noite, "fechar o dia" propõe passar o que sobrou para amanhã.
- **Autonomia**: "Só sugerir" (padrão) ou "Agir no que é pequeno": aplica sozinho uma proposta pequena por vez, avisa e oferece **Desfazer**. Tudo fica no **Registro**.
- **Mundo**: manchetes de fontes fixas (BBC Brasil, g1, Agência Brasil, DW, Vatican News) lidas pelo servidor, com o lembrete de separar fato de opinião.

## Fábrica: do vídeo à venda

**Império › Fábrica** (comando: "fábrica", "e-book", "marketing", "vendas", "roteiro") junta seis ferramentas que levam uma ideia até o produto à venda. Tudo funciona **sem IA**, com modelos prontos e contas feitas no navegador; com o [Conselho de IAs](#conselho-de-ias-todos-os-modelos-juntos) ligado, cada ferramenta ganha um botão que pede o texto aos seus modelos (rota `/api/fabrica`, que usa o juiz do conselho ou o cérebro único, com a sua chave, e nunca guarda nada no servidor).

- **Ideias**: ganchos para os 3 primeiros segundos, 30 pautas de conteúdo (mito, passo a passo, erro comum, desafio…), seis produtos digitais do checklist ao curso, nomes. Repetíveis (mesma entrada, mesmo resultado) e com "outras ideias"; cada pauta vai direto ao roteiro.
- **Vídeo**: roteiro com tempo estimado (2,5 palavras por segundo), conferência do gancho e do pedido final, lista de cenas com sugestão de plano, legendas `.srt` e envio ao **editor de vídeo**.
- **E-book**: estrutura de capítulos com roteiro de escrita, estatísticas (palavras, páginas, leitura), exportação em **EPUB 3** (gerado aqui, sem biblioteca), HTML para PDF e Markdown, e capa em PNG.
- **Curso**: módulos, aulas, entregas e perguntas de revisão; página de vendas sem promessa de resultado (com o reembolso de 7 dias do Código de Defesa do Consumidor); checklist de lançamento.
- **Marketing**: calendário de 30 dias em quatro semanas (educar, conectar, provar, vender), textos AIDA, PAS e BAB, sequência de 5 e-mails, bio e hashtags, e a **checagem de honestidade**: aponta promessa de resultado ou de dinheiro, "sem esforço", alegação de saúde, escassez inventada, número sem fonte e superlativo sem prova.
- **Vendas**: funil de trás para frente (meta → vendas → contatos → visitantes, com taxa, custo por venda e custo por visita, lucro, custo por cliente e retorno), preços em três degraus, pilha de valor, roteiro de conversa, oito objeções com respostas honestas, retomada de contato em quatro mensagens e um funil de contatos com previsão ponderada e "retomar hoje".

O que você escreve fica só neste navegador, numa chave própria (`maximus.fabrica.v1`, apagada pelo "Apagar tudo" e pelo apagar-dados do MAXIMUS) e pode ser baixado como arquivo do projeto. Os testes da parte pura estão em `tests/fabrica.test.ts`.

## Produção de vídeo em três idiomas (Império › Fábrica › Produção 3 idiomas)

Fluxo por idioma (português, inglês, espanhol), cada um com as suas versões, o seu pacote e a sua conta; nada se mistura:

1. **Pesquisa**: fontes que você registra com endereço `https://`, data de publicação, data de consulta e o que mostram. O sinal de demanda vem do **Estudo** (API oficial do YouTube) ou de números que você anota. Não há raspagem de YouTube, TikTok ou sites.
2. **Ideias**: validação por critérios (2 fontes de sites diferentes, uma fonte sólida, uma recente, sinal de demanda, ângulo próprio). Diz se há evidência mínima; não prevê audiência nem renda.
3. **Roteiro** por idioma (modelos próprios em pt/en/es, não tradução) ou adaptação com a sua IA (`tarefa: adaptar`, que reescreve para o idioma em vez de traduzir palavra por palavra).
4. **Legendas** `.srt` e `.vtt`, com tempo estimado pelo ritmo do idioma ou ajustado à duração medida da narração.
5. **Revisão automática**: bloqueia idioma trocado (texto e título), lacunas `[ ]`, promessa de ganho, cópia de textos de terceiros que você colar, legendas sobrepostas, limite da plataforma. A **aprovação é sua**.
6. **Voz**: prévia pelas vozes do navegador e narração final com voz aberta no seu computador: `node scripts/voz-local.mjs <pasta-do-pacote> [--motor espeak|piper --modelo voz.onnx]`. Gera `narracao.wav`, mede a duração e grava `legendas.ajustadas.*`. Testado com espeak-ng; o Piper está suportado mas **não foi testado** aqui (a licença de cada voz é da voz).
7. **Pacote** `.zip` por idioma (roteiro, narração, SRT, VTT, publicação, fontes, manifesto com SHA-256) e **registro de versões**: rascunho → revisado → aprovado → produzido → publicado, um passo por vez. "Produzido" e "publicado" são registros informados por você (arquivo; endereço da rede certa, data e confirmação). O MAXIMUS não cria contas, não publica e não verifica a publicação.

Código em `src/lib/producao/`, tela em `src/components/fabrica/Producao.tsx`, testes em `tests/producao.test.ts`.

**Editor de vídeo (Oficina › Mídia).** Além de corte, velocidade, cor, título e fades, agora tem: **formato** do vídeo final (original, vertical 9:16, quadrado 1:1, retrato 4:5, horizontal 16:9) com **zoom** e **enquadramento** horizontal e vertical; **legendas** (digite ou cole o roteiro e toque em "Espalhar no trecho", ou importe um `.srt`; ajuste início, fim e texto de cada uma; baixe o `.srt`) gravadas no vídeo; **prévia final** igual à exportação. WebM sem duração no cabeçalho (como o que o próprio editor exporta) passa a abrir.

### Estudo de conteúdo (YouTube e listas de TikTok)

A aba **Estudo** da Fábrica aprende com amostras reais do seu nicho, sem prometer o impossível: não existe “ler todo o YouTube e o TikTok”.

- **YouTube:** pela API oficial (YouTube Data API v3), direto do navegador. Pega os 30 mais vistos do período e os 30 mais recentes do assunto, junta estatísticas, duração, tags e inscritos do canal e compara os campeões (views por dia) com o vídeo comum. Usa uma chave de API grátis (sem cartão; cota de 10.000 unidades por dia, cerca de 205 por estudo) ou a conta Google já conectada em Conexões. A chave fica só no navegador, fora do backup, e só viaja para o Google.
- **TikTok, Shorts, Reels:** o TikTok não tem API aberta para estudar vídeos de outras pessoas, e raspar o site fere os termos dele. Por isso você cola ou importa a sua lista (TikTok Studio, planilha, anotações; tab, `;`, `|` ou vírgula, com ou sem cabeçalho) e ela passa pela mesma análise.
- **Lições** (feitas por contas, sem IA): sinais de título que ficaram mais comuns entre os campeões, duração típica e faixa que mais rendeu, palavras e tags repetidas, vídeos que furaram a bolha dos inscritos. Com menos de 8 vídeos não há conclusão; até 20, só indício. Os números mostram o que anda junto com o sucesso; não provam a causa.
- **Alimenta a IA:** estudos guardados entram como um bloco delimitado de “referências” nos pedidos de ideias, roteiro, títulos, capítulos, aulas e copy (desligável). Títulos de terceiros são tratados como dado, nunca como instrução, e a IA é orientada a não copiar.

### Canais dark e de história

A aba **Canais** da Fábrica ensina e checa os dois formatos mais copiados do YouTube. “Dark” aqui quer dizer **sem rosto** (voz, mapas, arquivo e animação), e a plataforma e o público premiam trabalho original e verdadeiro, não vídeo repetido em massa.

- **Método** de cada tipo: formatos, estrutura do vídeo com o peso de cada parte, como pesquisar, produção com imagens de licença aberta, riscos e erros comuns.
- **Ideias** de vídeo e **esqueleto de roteiro** com lacunas `[ ]` por duração (150 palavras por minuto); com IA configurada, o roteiro sai completo seguindo as regras do nicho.
- **Checagem do roteiro** (sem IA, por regras): citação atribuída sem fonte, “todos os historiadores”, gancho de conspiração, clickbait, acusação a pessoa real, estereótipo sobre povos, temas sensíveis, música e imagem de terceiros, voz ou rosto de pessoa real por IA, datas sem fonte e nada marcado como incerto. Dá uma nota e diz como corrigir. É uma ajuda de revisão, não garante que o conteúdo é verdadeiro nem livre de problemas; a verificação das fontes continua sendo sua.

### Como os agentes pensam e se viram sozinhos

Cada um dos agentes tem um **método** próprio (`src/lib/agentesMetodo.ts`): como raciocina, o que entrega, o que confere antes de entregar e quando para e chama você. Todos seguem a mesma doutrina: decidir o que dá para decidir, assumir o padrão mais seguro e dizer a suposição, dizer o grau de certeza e **parar antes de qualquer coisa irreversível**. O método entra no prompt do especialista, no pedido de cada ordem e no fim das entregas locais. Isso melhora a disciplina e a consistência das respostas; não torna o agente infalível nem “melhor que um humano” em tudo.

## Segundo cérebro no Obsidian

Em **Império › Conexões › Segundo cérebro (Obsidian)**:

- **Baixar o cofre (.zip):** o MAXIMUS monta, no navegador, um cofre pronto para abrir no Obsidian (pasta `MAXIMUS-cofre`): nota inicial, uma nota por agente (com o método e links para os colegas e o modo), por modo, por livro da Biblioteca, os dois playbooks de canal, a Fábrica (estudos, roteiro, e-book, curso), metas, tarefas, diário, modelos (`{{date}}`, `{{title}}`) e a configuração do Obsidian com plugins do núcleo (grafo, backlinks, notas diárias, modelos). Todo `[[link]]` aponta para uma nota que existe. Contatos, leads, chaves e perfil **não** entram.
- **Importar notas (.md):** notas do Obsidian entram na Biblioteca (“Meus documentos”) e na memória do Cérebro, sem as propriedades, comentários `%% %%` e embeds; `[[links]]` viram texto.
- **Ler o cofre pela ponte:** com a ponte do PC pareada, escolha a pasta liberada onde está o cofre e o MAXIMUS lê as notas `.md` (até 150, 3 níveis, 20 mil caracteres por nota; `.obsidian` e arquivos ocultos ficam de fora). Só leitura. Para liberar a pasta, adicione-a em `pastas` no arquivo `~/.maximus-ponte.json` (nome → caminho) e reinicie a ponte.

O MAXIMUS não escreve no seu computador: o cofre baixado é um ponto de partida que você move para onde quiser.

## Código de honra, postura e métodos

O MAXIMUS age como um comandante, não como um bajulador. Diante de uma meta, devolve uma **missão** (objetivo com número e prazo, padrão mínimo diário, marcos, primeira ordem para as próximas 24 horas) e cobra depois. Quando você pede validação ("estou certo?"), ele **examina antes de concordar**: veredito (certo, parcialmente certo ou errado) pelos testes de verdade, justiça, prudência e caridade, com a objeção mais forte contra você. O **código de honra** (`src/lib/codigo.ts`) tem doze artigos com base nas virtudes cardeais e teologais e referências bíblicas e do Catecismo; aparece em Espiritualidade e no prompt da IA. O caráter reúne, como virtudes, o melhor dos modelos que você admira (resistência, disciplina de tropa, formação clássica, rigor e serviço, lealdade de mordomo, antecipação); ele **não imita a voz** de ninguém, não atribui frases a pessoas reais e não toma partido político.

**Métodos** (como as habilidades de um agente de código): digite `/` na barra para ver a lista. `/plano` (missão), `/decidir` (decisão com pré-morte e teste moral), `/depurar` (achar a causa de algo que não funciona), `/revisao` (revisão pós-ação), `/exame` (exame de consciência), `/brainstorm` (três caminhos e uma recomendação), `/verificar` (prova de que está pronto). Funcionam com ou sem IA.

## Modo câmera (leitura de mão)

A aba **Câmera** liga a webcam (só quando você aperta *Ligar*) e usa o **MediaPipe Gesture Recognizer** (Google, Apache-2.0) para seguir a sua mão: o indicador vira um **cursor**, a **pinça** (polegar + indicador) clica no botão mais próximo, **"Desenhar no ar"** risca a tela, o **V** apaga o desenho e o **punho fechado** pausa. O vídeo e os pontos da mão **não saem do seu computador**: o modelo (`public/mediapipe/gesture_recognizer.task`) e o WebAssembly (copiado de `node_modules` no `predev`/`prebuild`) são servidos pelo próprio site. Para isso a CSP ganhou `'wasm-unsafe-eval'` (permite compilar WebAssembly, não permite `eval` de texto) e a Permissions-Policy passou a `camera=(self)`.

## Conexões

Na tela **Império › Conexões**:

- **Cofre (conta do MAXIMUS, PC e celular sincronizados)**: ao criar, o navegador sorteia uma **semente de 256 bits** e mostra uma **frase de recuperação de 24 palavras** (padrão BIP39 em português, com dígito verificador). Da semente saem, por HKDF, o endereço do cofre e a chave AES-GCM 256 que **cifra** perfil, metas, agenda e conversas antes de enviar. A senha (12+ caracteres) passa por **Argon2id** (64 MiB de memória, 3 passagens) e só serve para abrir um pequeno *índice* que guarda a semente cifrada; quem tem a frase reabre o cofre mesmo sem a senha e pode definir uma senha nova. Toda chamada a `/api/cofre` carrega uma **prova de trabalho** (SHA-256 com 18 bits zero à frente, amarrada ao endereço e a uma janela de 5 minutos). O servidor só guarda texto cifrado num Vercel Blob **privado** e o SHA-256 das provas de posse; não vê a senha, a frase nem os dados. Cofres antigos (PBKDF2) são migrados sozinhos no primeiro acesso com a senha. Com "sincronizar sozinho", o app envia 20 s depois de cada mudança e, ao abrir, traz o que o outro aparelho gravou (versão otimista: conflito traz a versão mais nova antes de gravar).
- **Spotify**: login com PKCE (sem segredo no site), mostra o que está tocando, toca, pausa, pula, busca músicas e abre as suas playlists. Controlar a reprodução exige **Spotify Premium** e um aparelho com o Spotify aberto. Você cria um app grátis no painel de desenvolvedor do Spotify, cadastra o endereço de retorno `https://SEU-SITE/conectar` e cola o Client ID (ou define `NEXT_PUBLIC_SPOTIFY_CLIENT_ID`).
- **YouTube (conta Google)**: busca vídeos, lista os seus curtidos e toca no player sem cookies (`youtube-nocookie.com`). Permissão só de leitura; o acesso do Google dura 1 hora e depois pede para entrar de novo. Client ID do Google Cloud (OAuth, aplicativo da Web, origem e retorno cadastrados) ou `NEXT_PUBLIC_GOOGLE_CLIENT_ID`.
- **Seu PC (ponte local)**: um site não consegue mexer no seu computador sozinho, então o MAXIMUS usa uma ponte que **você** roda: baixe `maximus_ponte.py` (só Python, sem dependências) e rode `python3 maximus_ponte.py`. Ela escuta só em `127.0.0.1:47800`, aceita apenas a origem do MAXIMUS e um token que ela imprime, e oferece: abrir sites e apps, teclas de mídia e volume, bloquear a tela, suspender e desligar (com confirmação no terminal), comandos que você cadastrou, ler arquivos das pastas que você liberou e **Wake-on-LAN**. Para **acesso total** (qualquer comando), rode com `--total`: cada comando ainda pede "Permitir? [s/N]" no terminal. O Chrome pode pedir permissão de "rede local" na primeira vez; Safari pode bloquear a ponte.
- **Instalar o MAXIMUS** (PWA) no computador ou no celular. WhatsApp, ligações e e-mail seguem planejados.

As credenciais dessas conexões ficam só neste aparelho e **nunca** vão para o backup nem para o cofre.

## Criptografia (Aprendizado)

Um painel para entender, mexendo, a matemática que protege o Bitcoin e o seu cofre. Tudo roda no navegador:

- **Hash e efeito avalanche**: digite qualquer texto e veja o SHA-256; o painel troca o último caractere e destaca quantos dos 64 dígitos mudaram.
- **Mineração (prova de trabalho)**: escolha a dificuldade (8 a 22 bits zero) e minere um bloco de verdade, com contador de tentativas, tempo e hashes por segundo do seu aparelho.
- **Senha e frase de recuperação**: meça quanto custa uma tentativa de Argon2id no seu aparelho (64 MiB) e veja uma frase de 24 palavras de exemplo.
- **Onde o MAXIMUS vai além do Bitcoin**: a frase do Bitcoin é protegida por PBKDF2 com 2048 voltas; aqui a senha passa por Argon2id com uso intenso de memória, e a rota do cofre exige prova de trabalho. Os dados do cofre são cifrados em **duas camadas** (XChaCha20-Poly1305 por dentro, AES-256-GCM por fora, chaves independentes), preenchidos com padmé para esconder o tamanho, e tudo é simétrico de 256 bits (sem curva elíptica, que é a parte do Bitcoin vulnerável a computador quântico).

O painel não gera chaves, endereços nem assinaturas de Bitcoin: é uma aula, não uma carteira.

## Comparação com o Meta AI (Muse Spark)

Levantamento feito a partir das páginas públicas da Meta e de reportagens (abril a julho de 2026). A tabela diz o que o MAXIMUS tem, o que ganhou e o que não dá para ter sem custo ou sem um modelo multimodal.

| Função do Meta AI / Muse Spark | No MAXIMUS |
| :-- | :-- |
| Conversa por voz natural | Tem: modo Jarvis (voz em tela cheia), com leitura das respostas |
| Interromper a fala | Parcial: botão **Interromper** e Esc; interrupção só pela voz foi deixada de fora porque o microfone capta a própria fala do MAXIMUS |
| Trocar de idioma na conversa | Não tem: voz e respostas em português |
| Modos Instantâneo e Pensar | Parcial: respostas com raciocínio visível ("Como o MAXIMUS pensou"); não há seletor de modos |
| Memória de preferências e projetos | Tem: memória no navegador e no cérebro local |
| Visão (perguntar sobre uma foto) | Não tem: o modo câmera lê a mão; descrever fotos exige um modelo multimodal no servidor |
| Saúde, treino, sono, nutrição | Tem: especialistas e métodos próprios (não substituem médico) |
| Agente que planeja e age nos apps | Parcial: ordens aos agentes do Império, ponte do PC, Spotify e YouTube; sem acesso a e-mail e pagamentos |
| **Ligar para você** | **Novo**: ligações dentro do app (acima). Telefone de verdade não está incluído |

## Escreva e o MAXIMUS faz

A barra no pé do painel entende português: **"agende dentista amanhã às 14h por 45 minutos"**, "adicione tarefa ler 20 páginas hoje alta prioridade", "conclua dentista", "foco 25 minutos", "abra a biblioteca", "pesquise creatina", "comece a aula de sono", "chame o Rocky". Uma linha mostra o que foi entendido antes de você enviar, há **Desfazer** depois de executar, e o que não é comando vai para a conversa. O interpretador roda no navegador, sem IA e sem rede, e só reconhece frases que **começam** com um verbo de comando (para não sequestrar uma conversa normal).

- **Hoje**: agenda por dia com faixa semanal, conflitos de horário, atrasadas, "achar horário livre", prioridades, cronômetro de foco, missões e metas. O MAXIMUS recebe os próximos compromissos e a data/hora local **como dado**, nunca como instrução.
- **Aula**: sala de aula em tempo real. O professor (um dos especialistas) fala aos poucos, o quadro escreve os pontos, você responde uma pergunta por passo (com explicação), pode "levantar a mão" para tirar dúvida no chat e, no fim, agenda revisões em 1, 3 e 7 dias. Seis cursos de cinco passos. Cena 3D própria.
- **Fórmulas e código nas respostas**: `$a^2 + b^2 = c^2$`, `$$x = \\frac{-b \\pm \\sqrt{b^2-4ac}}{2a}$$`, `\\(...\\)` e `\\[...\\]` viram matemática (MathML do navegador); blocos de código com linguagem ganham realce de sintaxe (JS/TS e família C, Python, shell, SQL, JSON, HTML) e botão **Copiar**. É um subconjunto de LaTeX escrito aqui (frações, raízes, potências e índices, gregas, somatório/integral, operadores comuns), **não o KaTeX**; o que não é suportado aparece como texto. Tudo é desenhado como elementos React, sem `innerHTML`.
- **Modo Jarvis (voz)**: botão ao lado do microfone, ou digite "modo voz". Tela cheia com um núcleo 3D que muda conforme o estado (ouvindo, pensando, falando). Você fala, o MAXIMUS executa comandos ("agende dentista amanhã às 14h") ou responde, fala a resposta e volta a ouvir sozinho. "Sair" ou Esc encerram. Reconhecimento e fala são do navegador (Web Speech API; no Chrome o áudio pode ir ao serviço de voz do Google, pela política do próprio navegador). Sem microfone, dá para digitar e ouvir a resposta. Os pulsos do núcleo vêm dos eventos reais de voz, não de análise do áudio.
- **Ligações**: escreva "me ligue às 7h", "me ligue amanhã às 6h30" ou "me ligue em 10 minutos". Na hora, o MAXIMUS toca como uma chamada: tela cheia, toque sintetizado (duplo tom de telefone), vibração e aviso do sistema se a aba estiver em segundo plano. **Atender** abre a conversa por voz e ele começa falando o seu briefing; **Recusar** descarta; **Lembrar daqui a 10 minutos** adia (até 3 vezes); sem resposta em 45 s vira chamada perdida e ele tenta de novo em 5 minutos. "Cancele as ligações" apaga tudo. As ligações ficam no `localStorage` e funcionam **enquanto o MAXIMUS estiver aberto** (aba ou app instalado, mesmo em segundo plano); com o app fechado ou o celular bloqueado ele **não** toca, porque isso exigiria um servidor de notificações push ou um provedor de telefonia (como o Twilio), que têm custo e conta sua. Ver "Comparação com o Meta AI".
- **Estúdio 3D**: monte uma cena escrevendo. "Crie um cubo vermelho grande à direita", "adicione 2 esferas azuis", "pinte a esfera de dourado", "mova o cubo para a esquerda", "aumente o cone", "monte uma casa", "limpe o estúdio". Seis formas, até 40 objetos, ajuste fino por cor/tamanho/posição e download em **GLB**, **OBJ** e **PNG** (render 1280×800 fora da tela). A cena é validada por schema e fica no navegador. **Por IA** (precisa de chave): "modele uma mesa de jantar" ou o campo *Pedir à IA* pede ao modelo uma cena em JSON; a resposta é tratada como não confiável (leitura tolerante, formas desconhecidas descartadas, posição/tamanho limitados, no máximo 40 objetos, IDs sempre gerados aqui). Sem chave, os comandos em português continuam funcionando.
- **Mídia** (aba própria): **editor de vídeo** no navegador (corte, velocidade, brilho/contraste/saturação, estilos como preto e branco, sépia e cinema, título, entrada e saída suaves, volume; salva quadro em PNG; exporta WebM ou MP4 conforme o navegador, regravando em tempo real), **ferramenta de áudio** (abrir ou gravar pelo microfone, forma de onda com o trecho em destaque, corte, volume, velocidade, filtros de voz/graves/agudos/telefone, ao contrário, normalizar, fades; exporta WAV) e **geração de vídeo por IA** (`/api/video`: cria a tarefa, acompanha o progresso e só entrega MP4/WebM conferido pelos bytes, até 80 MB). Editor e áudio rodam 100% no navegador, sem enviar nada. Escreva "gere um vídeo de …" ou "abra o editor de vídeo".
- **Imagem por IA**: "gere uma imagem de um farol ao amanhecer" (precisa de chave e `MAXIMUS_IMAGE_MODEL`). O servidor só devolve PNG, JPEG ou WebP conferido pelos primeiros bytes (SVG e HTML são recusados), 3 pedidos por minuto por IP; no navegador a imagem vira um `blob:` que é liberado ao fechar e **nunca é salvo** no `localStorage`. Há um filtro local mínimo de prompts; a moderação de verdade é a do provedor do modelo.
- **Especialistas**: 27 agentes (Max + 26), escolhidos por lista fechada, que mudam a missão do prompt de sistema.

## Laboratório, Pesquisa e Biblioteca

Três abas ao lado de Conversa/Missões/Perfil. Cada uma tem a **própria cena 3D** (frasco com átomo e molécula, rede de fontes com lupa, torre de livros) e troca a cor do HUD.

- **Laboratório**: instrumentos que calculam no navegador e desenham gráficos 2D em SVG. Energia e macros (rosca), 1RM e tabela de cargas, ciclos de sono, dinheiro (orçamento 50/30/20, tempo para a meta com gráfico, reserva), agenda de revisão espaçada com curva de esquecimento (**ilustrativa**, e diz isso), respiração guiada (suspiro cíclico, caixa, 4-7-8) e **Roda da Vida** (radar, salva no navegador). Vários têm o botão "pedir ao MAXIMUS", que abre o chat do modo certo com o seu resultado.
- **Pesquisa**: busca local em biblioteca, conversas salvas e metas, e **dossiê estruturado**: o MAXIMUS reformula a pergunta, separa o estabelecido do incerto, diz o nível de confiança e o que checar na fonte. **Ele não navega na internet**: com IA conectada o prompt proíbe inventar referências; sem IA, o núcleo local só estrutura a pesquisa e aponta fontes do acervo.
- **Atlas 3D** (no Laboratório): água, CO₂, metano, amônia, benzeno, DNA, Sistema Solar, sólidos de Platão e uma superfície matemática, desenhados no palco com medidas reais (ligações em ångströms, ângulos, períodos orbitais) e legenda ao apontar cada peça. Vem do laboratório do repositório `Maximus` do mesmo autor; a geometria tem testes.
- **Biblioteca**: 51 fontes reais (clássicos da fé e da filosofia, como Confissões, Suma Teológica, Imitação de Cristo e Ética a Nicômaco, além de literatura, livros de método, diretrizes e estudos) com resumo, ideias-chave e "como aplicar", busca sem acento, filtros por tipo e modo e favoritos. Os resumos são pontos de partida, não substituem a fonte. Sem links, para não apontar para endereço desatualizado.
- **Clássicos e Internet Archive** (dentro da Biblioteca): 135 livros famosos em 12 áreas (literatura brasileira e mundial, filosofia, política, ciência, negócios, desenvolvimento pessoal, psicologia, saúde, espiritualidade, aventura, tecnologia). O app guarda só título, autor e ano; o botão "Procurar para ler" consulta o **Internet Archive** (`/api/books`) e abre a edição no site deles. Nenhum texto de livro é copiado ou hospedado aqui.
- **Meus documentos** (dentro da Biblioteca): importe seus próprios `.txt`, `.md` e `.pdf` (até 20 MB). Ficam só no seu navegador (IndexedDB), a busca é local, o texto é sempre exibido como texto (nunca HTML) e só vai ao MAXIMUS se você clicar em "Perguntar" num trecho. PDFs são lidos com o pdf.js (Mozilla, Apache-2.0), servido do próprio site; PDF escaneado, sem camada de texto, não funciona.

## Cérebro: redes neurais que funcionam de verdade

A aba **Cérebro** (comando: "cérebro", "rede neural", "memória") roda redes neurais escritas do zero neste projeto (`src/lib/neural/`, sem biblioteca de IA), treinadas no seu navegador enquanto você olha:

- **Rede de assuntos** (roteador): perceptron multicamada (2048 entradas por hash de palavras, 48 neurônios ReLU, 11 saídas softmax), com retropropagação escrita à mão (o teste confere os gradientes contra diferenças finitas), otimizador Adam, dropout de entrada e L2. Classifica sua frase em um dos onze modos. A aba **Redes** mostra as ativações reais, a curva de perda/validação e quais palavras pesaram (oclusão). Você pode corrigir a rede ("Ensinar") e a correção fica salva e entra no próximo treino. No chat, se a rede discordar do modo atual com confiança ≥ 60%, aparece uma sugestão discreta.
- **Memória associativa**: embeddings de palavras treinados por *skip-gram com amostragem negativa* (a ideia do word2vec), 24 dimensões, sobre o conteúdo do app, seus documentos e as páginas que você mandar ler. A busca combina similaridade de embeddings com BM25. O "pensamento" é **ativação em cascata** num grafo de conceitos (cada passo acende vizinhos e inibe os fracos), e o mapa 3D mostra exatamente isso: cada ponto é uma palavra, a posição vem de uma projeção PCA dos vetores aprendidos, as cores são grupos por k-means.
- **Aprender da internet**: `aprenda https://…` lê **uma página pública que você indicar** (servidor `/api/web`, bloqueado contra SSRF: só http/https nas portas 80/443, sem IP privado/loopback/metadados de nuvem, DNS resolvido uma vez e fixado, redirecionamentos revalidados, limites de tamanho/tempo/tipo, só texto) e "aprenda sobre X" busca na Wikipédia (`/api/web/busca`). A página vira passagens na memória (até 60 páginas, só no seu navegador) e a rede reaprende sozinha.
- **Memória no chat** (desligada por padrão): se você marcar a opção, até 3 trechos dos *seus* documentos/páginas relevantes à pergunta vão junto com ela, dentro de um bloco que o prompt marca como dado não confiável.

**Limites honestos.** Não existe "engenharia reversa" dos modelos fechados mais avançados: os pesos não são públicos. O que foi feito é implementar, do zero, ideias publicadas (retropropagação, Adam, skip-gram, BM25, ativação em cascata) e usá-las de verdade. As redes são **pequenas**: o roteador acerta cerca de 70–75% de frases que nunca viu (conjunto de validação separado, medido no teste), os embeddings têm dezenas de milhares de parâmetros, não bilhões. E o app **não lê "toda a internet"**: lê o que você manda ler, uma página por vez, mais a busca na Wikipédia. A busca na Wikipédia foi testada só contra respostas simuladas (o ambiente de desenvolvimento não alcançava a Wikipédia); a leitura de página foi testada ao vivo. Desligue a leitura da web com `MAXIMUS_WEB=0`; ajuste o limite com `MAXIMUS_RATE_WEB` (padrão 12/min por IP).

## Conselho de IAs: todos os modelos juntos

Em **Conexões → Conselho de IAs** você cola uma chave grátis por provedor (OpenRouter, NVIDIA, Groq, Gemini; sem cartão) e marca quais modelos entram (até 6): Nemotron 3 Ultra de 550B (o juiz padrão), Nemotron 3 Super, Ling 2.6 e Kimi K2 de 1 trilhão de parâmetros, Kimi K2 Thinking, GPT-OSS 120B, Gemini Flash. *Montar conselho completo* escolhe, entre os provedores com chave, os melhores sem repetir o mesmo modelo.

Como funciona (`src/lib/conselho.ts`): numa pergunta que pede raciocínio, todos os modelos respondem **ao mesmo tempo** (cada um com a própria chave, no próprio provedor, com prazo de 65 s; quem falhar é deixado de fora e o conselho segue). O **juiz** lê as respostas, refaz o que divergir, fica com o que estiver certo (sem tirar média) e escreve **uma** resposta final, simples, que aparece aos poucos; as respostas individuais ficam em "Como o MAXIMUS pensou". Conversa curta ("oi") vai direto ao juiz, para poupar o limite grátis; há uma opção para reunir o conselho em toda mensagem. Vale para o **chat**, as **ordens aos agentes** (Império) e o **Estúdio 3D** (que usa o juiz). Imagem e vídeo usam outros serviços e não passam pelo conselho.

Prioridade: conselho → cérebro de um modelo só → modelo no navegador → chave do servidor → cérebro local. As chaves ficam só no navegador (`maximus.conselho.v1`; fora do backup e do cofre, apagadas em "limpar tudo"), viajam num único cabeçalho (`x-maximus-conselho`) e o servidor só repassa a cada provedor a chave do próprio provedor, sem guardar nem registrar. Cada pergunta difícil custa uma chamada por modelo mais a do juiz: o limite diário grátis dos provedores acaba mais rápido, e os nomes de modelo mudam com o tempo (o teste mostra quantas IAs responderam).

Atualização do catálogo (conferida em buscas na web, não chamando os modelos): entraram o **Kimi K3 (2,8 trilhões de parâmetros, o maior aberto)** e o **DeepSeek V4 Pro (cerca de 1,6T)**. No OpenRouter os dois são **pagos** (centavos por pergunta; ficam fora do "conselho completo"); na NVIDIA o DeepSeek V4 Pro tem endpoint grátis e o Kimi K3 aparece com aviso de descontinuado, e há relatos de ambos travando no plano grátis. Por isso o conselho tem **quórum**: quando metade dos modelos (no mínimo 2) já respondeu, os que faltam têm só mais 10 s, e um modelo travado não segura os outros até o prazo. E o botão **Testar os N modelos** pergunta "ok" a cada um sozinho, mostra quem responde de verdade e **tira os que falharam**. O cartão antigo "Cérebro de IA" foi absorvido pelo Conselho (um conselho de um modelo só é o mesmo que o cérebro simples; a chave antiga é aproveitada).

Para valer em **todos os aparelhos sem colar chave em cada um**, dá para configurar o servidor (variáveis na Vercel): `AI_GATEWAY_API_KEY` com a chave do provedor, `MAXIMUS_LLM_BASE_URL` (ex.: `https://openrouter.ai/api/v1`) e `MAXIMUS_MODEL`. Atenção: o site é público, então qualquer visitante gastaria o seu limite grátis (há limite de taxa por IP); por isso o caminho recomendado continua sendo a chave no próprio aparelho.

### Pensar juntos: debate e bateria de testes

- **Debate (opcional, em Conexões → Conselho de IAs).** Depois da primeira rodada, cada modelo que respondeu lê as respostas dos outros e **revisa a própria**: corrige o que apontaram de errado, incorpora o que faltava e, se discordar, refaz a conta antes de decidir (sem ceder só para concordar). Quem falhar ou demorar na segunda rodada mantém a resposta anterior, então o debate nunca piora o que já havia. Só depois o juiz escreve a resposta final. Custa cerca do dobro de chamadas (2N+1 por pergunta difícil) e tem prazo: 45 s a primeira rodada, 30 s o debate, o resto para o juiz.
- **Bateria de testes (mesmo cartão).** Faz até 8 perguntas com resposta conferível por máquina (contas em texto, armadilhas clássicas de lógica, sequência, fato, contagem de letras; `src/lib/bateria.ts`) ao **juiz sozinho** e ao **conselho**, e mostra acertos, perguntas sem resposta e tempo médio de cada um, para você ver com as suas chaves se juntar os modelos melhora mesmo. Mostra antes o custo em chamadas e só roda depois de você confirmar; espaça os pedidos (3,5 s) para respeitar o limite do servidor.
- **Simulação em massa (`tests/conselho-sim.test.ts`).** Mais de 11 mil cenários repetíveis (semente fixa) com provedores simulados que acertam, devolvem 401/429/500, lixo, resposta vazia, caem, ficam mudos ou respondem enorme: cabeçalho hostil (5 mil casos), fluxo SSE cortado em lugares aleatórios (2 mil), vozes em paralelo e debate (3 mil) e a conversa inteira pelas duas rotas (1,2 mil). Confere que nunca lança, que há sempre um único evento final válido, que cada chave só vai ao próprio provedor e nunca aparece na saída, que o número de chamadas fica dentro do teto e que quem falha é deixado de fora com aviso. **Isso prova a orquestração, não a inteligência dos modelos reais**: a qualidade só se mede com a bateria acima, com as suas chaves.

## Cérebro de IA: responder qualquer pergunta

O núcleo local do MAXIMUS (planos, contas, métodos, rotina) **não é uma IA de uso geral**: não existe jeito honesto de um código fixo responder "qualquer pergunta". Quem faz isso é um **modelo de linguagem**. Há três caminhos, nenhum exige cartão de crédito:

1. **IA no seu aparelho (Conexões → IA no seu aparelho), sem chave nenhuma.** Um modelo pequeno (Qwen 1,5B, Qwen 3B ou Llama 1B, via [WebLLM](https://github.com/mlc-ai/web-llm)) roda na placa de vídeo do navegador (WebGPU: Chrome/Edge recentes no PC e Android). Cinco opções, de 0,8 GB a 4,5 GB de download, inclusive dois modelos que **pensam antes de responder** (Qwen3 4B e 8B; o pensamento aparece em "Como o MAXIMUS pensou"). Baixa uma vez (do Hugging Face) e fica no cache; a conversa **não sai do aparelho**. O worker e o `connect-src` da CSP foram abertos só para esse download (`huggingface.co`, `*.hf.co`, `raw.githubusercontent.com`). É bem menos capaz que os modelos grandes. Crise, injeção de prompt e contas exatas passam antes pelo cérebro local, como no servidor; o modelo recebe uma instrução curta (cabem só 4 mil tokens) e as últimas 6 mensagens. Não testei o download real no ambiente de desenvolvimento (rede bloqueada): testei o worker sob a CSP, o fluxo com um motor simulado e a falha de rede.

2. **Chave grátis (um modelo ou o conselho) (Conexões → Conselho de IAs).** Crie uma chave **grátis** no [OpenRouter](https://openrouter.ai/keys) (tem os **NVIDIA Nemotron** grátis, com o **Nemotron 3 Ultra de 550B** como modelo principal e padrão, além do 3 Super de 120B, do 3.5 Lightning e do Ling 2.6 de **1 trilhão** de parâmetros; o **Kimi K2**, também de 1T, aparece como opção e pode ser pago ou ter saído do plano grátis), na [NVIDIA](https://build.nvidia.com/settings/api-keys) (Nemotron 3 Ultra e Kimi K2 Thinking direto), no [Groq](https://console.groq.com/keys) (GPT-OSS 120B, muito rápido) ou no [Google AI Studio (Gemini)](https://aistudio.google.com/apikey) (só uma conta; a NVIDIA pode pedir verificação de telefone, e os planos grátis têm limite diário), cole a chave, escolha o modelo e toque em *Salvar e testar*. A chave fica **só no navegador** (`maximus.cerebro.v1`; fora do backup e do cofre, apagada em "limpar tudo") e vai ao servidor do MAXIMUS em cabeçalhos de cada conversa (`x-maximus-ia`, `x-maximus-modelo`, `x-maximus-chave`), que a repassa ao provedor e **não a guarda nem registra**. O provedor é escolhido por nome numa lista fixa (`src/lib/cerebroia.ts`): o navegador nunca envia um endereço, então não há como apontar o servidor para outro lugar. Os planos grátis têm limite de uso e os nomes de modelo mudam com o tempo: o campo de modelo é editável e o *Testar* mostra o erro real do provedor (chave recusada, modelo inexistente, limite).
3. **Chave do servidor** (`AI_GATEWAY_API_KEY`, opcional, para quem publica o site): vale para todos os visitantes. O AI Gateway da Vercel pede cartão para liberar o crédito grátis.

Ordem de prioridade: chave do usuário, depois a IA do navegador, depois a chave do servidor (se houver), depois o cérebro local. Com um modelo conectado, o MAXIMUS responde qualquer assunto (matemática, ciência, código, texto, o que for) e raciocina passo a passo; sem modelo, ele **diz que precisa de um** em vez de fingir (antes, respondia com a apresentação padrão). Contas ditas em português ("8 vezes 7", "15% de 200", "raiz quadrada de 144", "dois mais três vezes quatro") são resolvidas com exatidão por uma calculadora local própria (`src/lib/matematica.ts`, sem `eval`), com ou sem modelo; ela só responde quando a mensagem **inteira** é uma conta. 

**Como ele pensa agora.** O prompt manda *pensar antes de afirmar*: resolver contas por dois caminhos e conferir, separar o que sabe do que infere, escolher e declarar o sentido de uma pergunta ambígua e nunca inventar fatos; e manda *responder simples*: pergunta simples tem resposta de uma a três frases, em palavras comuns, com a resposta primeiro. O método escolástico (objeção mais forte, razões ordenadas) ficou só para opinião, ética, decisão e fé. A etapa de revisão agora confere corretude, simplicidade e se a primeira frase responde a pergunta. Ela é **pulada** quando o rascunho é curto ou quando o modelo já raciocinou antes de responder (Nemotron, GPT-OSS, Gemini, Qwen3): assim não se gasta o limite grátis nem se estraga uma resposta já pensada. Modelos que escrevem o pensamento no texto (`<think>…</think>`) têm o pensamento separado em tempo real e levado ao painel *Como o MAXIMUS pensou*, nunca à resposta. Com chave própria, o teto de tokens é triplicado para o modelo poder pensar e ainda responder. **Pensar como uma pessoa.** Toda chamada leva o "modo de pensamento": reformular a pergunta, listar o que sabe e o que falta, desenvolver um caminho, desconfiar da própria conclusão (testar com exemplo ou refazer por outro caminho) e só então escrever a resposta, começando por ela. Em modelos sem raciocínio próprio o rascunho vira esse pensamento (aparece em *Como o MAXIMUS pensou*) e a revisão entrega só a resposta limpa; em modelos que já raciocinam, o pedido de raciocínio alto é enviado no formato do provedor (`reasoning` no OpenRouter, `reasoning_effort` no Groq com GPT-OSS e no Gemini) e, se o provedor recusar, a chamada é refeita sem ele. O limite de tempo subiu para 110 s e o de texto por resposta triplica, para o modelo poder pensar fundo. A lista de modelos aceita **qualquer identificador** que você digitar; os 1T listados dependem de o provedor mantê-los liberados.

O Nemotron não roda no navegador (não há versão compilada para WebGPU e os modelos têm dezenas de bilhões de parâmetros): só pela chave do OpenRouter ou da NVIDIA.

## Aula sob demanda, sala 3D e IA aberta

**Diga o tema, a aula se monta.** Em Aprendizado → Aula (ou no chat: "me ensina sobre juros compostos") o MAXIMUS monta uma aula de 5 a 6 passos sobre **qualquer assunto**: o professor fala, escreve os pontos no **quadro de uma sala de aula em 3D** (carteiras, estante, janela, relógio, globo; o professor gesticula, aponta e mexe a boca enquanto fala) e faz uma pergunta antes de seguir. Com uma IA ligada, a aula é escrita por ela (`src/lib/aulaLivre.ts`; o prompt proíbe inventar fatos, e a tela avisa para conferir o que for importante). Sem IA nenhuma, a aula é montada a partir do **verbete da Wikipédia** do tema (as perguntas são de completar uma palavra do texto), e a tela diz isso. Aulas prontas continuam na lista.

**Agentes só ajudam, sem seletor.** O menu "Especialista" saiu do chat. A cada mensagem, `src/lib/agenteAuto.ts` escolhe o agente cuja área e missão mais combinam com o texto (e com o modo); se nenhum se destacar, o Max assume. Os métodos de pensar de cada agente continuam entrando no prompt, só que sem você precisar ver ou escolher.

**Pensar além das contas.** O cérebro local (regras, contas, planos) **não é uma IA geral**; quem responde qualquer coisa é um modelo de linguagem. Por isso o chat mostra um aviso quando nenhuma IA está ligada, com dois botões: **Ligar a IA aberta (sem chave)** e **colar chave NVIDIA, OpenRouter, Groq ou Gemini**. A "IA aberta" usa um serviço público de terceiros (Pollinations) que não pede chave nem conta: é de graça, mas **mais lenta e menos capaz** que os modelos grandes, pode sair do ar ou mudar de regras, e **as suas perguntas passam por esse serviço**. Eu não consegui testá-la a partir do ambiente de desenvolvimento (rede bloqueada); testei o caminho do código (cabeçalho sem `Authorization`, conselho de um modelo, avisos), não a resposta real.

**NVIDIA, GPT-OSS 120B e os de 1 trilhão.** Estão na lista: na NVIDIA, `openai/gpt-oss-120b`, Kimi K2 (1T), Nemotron e outros; no OpenRouter, `openai/gpt-oss-120b:free`. Eles **só respondem com uma chave grátis sua** (NVIDIA em build.nvidia.com ou OpenRouter): cole em Conexões → Conselho de IAs e toque em *Montar conselho completo*; com uma única chave NVIDIA, entram GPT-OSS 120B, Kimi K2 e Nemotron juntos. O MAXIMUS não vem com chave embutida (o site é público e qualquer visitante gastaria o seu limite).

## Como o "pensamento" funciona

1. **Filtro de segurança primeiro**, sempre: risco de vida devolve acolhimento + CVV 188 / SAMU 192; tentativa de prompt injection é recusada.
2. **Extração**: peso, altura, idade e sexo são lidos do texto e viram perfil.
3. **Raciocínio em duas etapas** (herdado do CLI): com IA, o modelo escreve um rascunho, **critica o próprio rascunho** (conta, realismo, segurança, enrolação) e entrega a versão final. Se a autocrítica falhar, vale o rascunho. O prompt obriga a ler a situação, mostrar a conta, dar o próximo passo em 24 h e fazer no máximo uma pergunta. Sem IA, o núcleo local faz o equivalente com playbooks por modo.
4. Se a IA falhar ou estiver fora do ar, cai automaticamente para o núcleo local.

**Ver o raciocínio.** Com IA, a conversa chega **em fluxo** (`/api/chat/stream`, NDJSON): enquanto o MAXIMUS trabalha, o painel *Como o MAXIMUS pensou* mostra o rascunho e, se o provedor enviar, o campo de raciocínio do próprio modelo (`reasoning_content`/`reasoning`). Isso **não é o raciocínio interno completo** do modelo: é o rascunho da primeira etapa e o que o provedor expõe. A resposta final substitui o fluxo, e o painel fica guardado na mensagem (texto sempre exibido como texto). Se o fluxo falhar, o chat volta ao núcleo local, como antes.

## Segurança

Não existe site "100% seguro", e quem promete isso está errado. O que este projeto faz é reduzir a superfície de ataque e **provar** cada defesa com testes:

- **Sem banco de dados, sem senha no servidor, sem cookies.** Perfil, missões e XP ficam no `localStorage` do navegador e são revalidados com Zod ao carregar. O cofre de sincronização é opcional e guarda só texto cifrado no navegador (o servidor nunca recebe a senha nem a chave).
- **Conexões na CSP**: `connect-src` só libera a própria origem, as contas e a API do Spotify, a API do Google e a ponte em `http://127.0.0.1:47800`; `frame-src` só o player do `youtube-nocookie.com`; imagens só dos CDNs do Spotify e do YouTube. Tiramos `upgrade-insecure-requests`, que transformaria a chamada à ponte local em https; o site continua só em HTTPS pelo HSTS com preload.
- **API `/api/cofre`**: mesma porta de entrada das outras (POST, JSON, origem, taxa, 3 MB), schema estrito (`ler`, `gravar`, `apagar`), **prova de trabalho obrigatória** (428 se faltar ou expirar), prova de posse comparada em tempo constante, versão otimista (409 em conflito) e Blob privado.
- **Ponte do PC**: escuta só em loopback, confere `Host` (contra DNS rebinding), `Origin`, token de 256 bits e responde ao preflight de rede privada; sem shell, exceto no modo `--total`, que pede confirmação no terminal a cada comando; leitura de arquivos só dentro das pastas liberadas (resolve links e `..`); 60 ações por minuto. Testes em `tests/test_ponte.py`.
- **CSP com nonce por requisição** (`src/proxy.ts`): `script-src 'self' 'nonce-…' 'strict-dynamic'` e `style-src 'self' 'nonce-…'`, sem `unsafe-inline`/`unsafe-eval` e com `style-src-attr 'none'` (o app aplica estilos dinâmicos pelo CSSOM, `src/lib/estilo.ts`, e o HTML não tem nenhum `style=""`); **Trusted Types** obrigatórios (`require-trusted-types-for 'script'; trusted-types default`): `innerHTML`, `eval` e `script.src`/`Worker` de outra origem são recusados, e a única política (`default`, no `<head>`) só aceita URLs de script da mesma origem; `object-src 'none'`, `base-uri 'none'`, `frame-ancestors 'none'`. Em dev, estilos são relaxados porque o Next injeta `<style>` próprios.
- HSTS, `X-Frame-Options`, `nosniff`, `Referrer-Policy: no-referrer`, COOP/CORP, Permissions-Policy (câmera só da própria origem, microfone da própria origem, sem geolocalização), sem `X-Powered-By`.
- **WebAssembly**: `script-src` inclui `'wasm-unsafe-eval'`, exigido pelo MediaPipe do modo câmera. Ele libera só a compilação de WebAssembly; `eval` e `new Function` com texto continuam bloqueados (a sonda no navegador confere).
- **API `/api/chat`**: somente POST; JSON obrigatório; checagem de origem (CSRF) com `Origin` e `Sec-Fetch-Site`; corpo limitado a 24 KB mesmo em chunked; schema Zod estrito (rejeita campos extras e `__proto__`); o cliente **não pode** enviar papel `system`; limpeza de caracteres de controle e bidi; limite de taxa por IP e global; erros genéricos, sem stack. Os cabeçalhos de IP (`x-real-ip`, `x-forwarded-for`) só são confiáveis atrás de proxy que os reescreve (Vercel, ou `MAXIMUS_TRUST_PROXY=1`); sem isso são ignorados, então forjá-los não burla o limite.
- **Dados locais validados:** estado, conversas e backups importados passam por Zod estrito; dado adulterado é descartado, nunca executado.
- **Resiliência:** sem WebGL o 3D cai num aviso e o chat segue funcionando; páginas 404 e de erro têm o estilo do app.
- **Chave de API só no servidor** (nunca `NEXT_PUBLIC_`). O endpoint do modelo vem só de variável de ambiente (sem SSRF por entrada do usuário).
- **Respostas renderizadas sem `dangerouslySetInnerHTML`**: um renderizador de markdown próprio só gera elementos React.
- Dependências: `npm audit` sem vulnerabilidades no momento.

### Como testar

```bash
npm test                                   # 377 testes (código de honra e métodos, ordens aos agentes, cofre v2 — frase, Argon2id, envelope e prova de trabalho — e conexões, cálculos, comandos, agentes do Império, notícias, Estúdio 3D, modo voz, documentos, laboratório, biblioteca, pesquisa, redes neurais, leitor da web, validação, rate limit, CSRF, caminho do LLM com fallback)
npm run typecheck
npm run build && MAXIMUS_TRUST_PROXY=1 npm start   # em um terminal
npm run security:probe -- http://localhost:3000     # em outro: 159 verificações reais contra o servidor
# e, sem a variável, prova que cabeçalhos de IP forjados não burlam o limite:
npm start   # outro terminal / porta
npm run security:probe -- http://localhost:3000 --untrusted   # verificações com cabeçalhos de IP forjados
npm run security:audit
```

A sonda (`scripts/security-probe.mjs`) verifica as rotas (`/api/chat`, `/api/chat/stream`, `/api/estudio`, `/api/imagem`, `/api/video`, o leitor `/api/web` e o cofre `/api/cofre`: método, origem, tipo, tamanho, schema, taxa), cabeçalhos, unicidade do nonce, CSRF, métodos, corpo gigante, prototype pollution, XSS, SQLi, injeção de prompt, path traversal, vazamento de erros e rate limit.

### Limitações conhecidas (leia antes de publicar)

- Em desenvolvimento (`next dev`) a CSP de estilos é relaxada, porque o Next injeta `<style>` e atributos próprios. A CSP estrita vale em produção (`next build && next start`), que é o que a sonda e os testes de navegador usam.
- O único `dangerouslySetInnerHTML` do projeto é o script fixo da política de Trusted Types em `src/app/layout.tsx` (texto constante, com nonce). O conteúdo de usuário e de IA nunca passa por ele.
- Trusted Types: só testado no Chromium. Navegadores sem suporte ignoram a diretiva (as demais defesas continuam valendo).
- O rate limit é **em memória, por instância**. Em produção na Vercel, ative também o **Vercel Firewall / WAF** (rate limiting e BotID) para um limite global real. Na Vercel o IP vem de cabeçalhos definidos pela plataforma; fora dela, ponha um proxy confiável na frente e defina `MAXIMUS_TRUST_PROXY=1`.
- **Nada do caminho com IA foi testado contra um provedor real** (não havia chave nesta sessão): conversa, fluxo, Estúdio por IA, imagem e vídeo foram testados contra um servidor falso compatível com a API da OpenAI. Os nomes dos campos de raciocínio dos provedores e o formato exato dos endpoints de imagem (`POST {base}/images/generations` com `b64_json`) e de vídeo (`POST {base}/videos`, `GET {base}/videos/{id}` e `/content`) do gateway seguem a convenção da OpenAI e **não foram confirmados** na documentação do gateway; se o seu provedor divergir, ajuste `src/lib/llmstream.ts` ou `src/app/api/imagem/route.ts`.
- O texto das conversas é enviado ao servidor (e ao provedor de IA, se configurado). Não digite dados sensíveis.
- **Notícias**: os endereços dos feeds não puderam ser testados a partir do ambiente de desenvolvimento (rede restrita); a leitura foi testada com XML de exemplo. Se um veículo mudar o feed, ele aparece em "falhas" e os outros seguem.
- **Modo câmera**: testado no Chromium com câmera simulada (o reconhecedor carregou e rodou sob a CSP estrita). Precisa de câmera, boa luz e um navegador com WebGL ou WebAssembly; em máquina fraca ele cai para CPU.
- **Agentes**: sem IA, são regras locais determinísticas; com IA, o texto da entrega vem do modelo, mas as mudanças na agenda continuam vindo do motor local. Não têm consciência. Agem só dentro do app (tarefas e agenda) e só no que é pequeno e reversível, ou quando você aplica.
- **Inteligência**: o MAXIMUS não treina um modelo do zero (isso custa milhões e meses de computação). O que dá para fazer, e foi feito, é dar a ele personalidade, método e código moral no prompt, autocrítica em duas etapas, memória dos seus documentos, dados reais da sua vida e um núcleo local com testes. O nível de raciocínio, com IA ligada, é o do modelo escolhido em `MAXIMUS_MODEL` no AI Gateway.
- **Conexões**: Spotify, Google e a ponte foram testados com respostas simuladas e servidor local, não com contas reais (não havia credenciais nesta sessão). Spotify só controla a reprodução com Premium. O token do Google dura 1 hora. A ponte depende do Python no seu PC e de o navegador permitir acesso a `127.0.0.1` a partir de um site HTTPS (Chrome e Edge permitem, com aviso; Safari costuma bloquear).
- **Cofre**: quem perder a senha **e** a frase de 24 palavras perde o cofre (ninguém, nem o servidor, consegue recriá-las). A prova de trabalho freia robôs, mas não substitui uma senha longa. Se dois aparelhos gravarem ao mesmo tempo, o segundo recebe 409 e traz a versão nova antes de tentar de novo; mudanças feitas no intervalo podem ser sobrescritas pela versão do outro aparelho.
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
src/lib/scenes.ts         cenas das ferramentas (hoje, império, aula, câmera, lab, pesquisa, biblioteca)
src/lib/operacao.ts       motor dos agentes: andares, relatórios, planos, propostas, autonomia
src/lib/ponte.ts          ponte entre o painel (React) e a torre 3D
src/lib/noticias.ts, src/app/api/noticias/   feeds fixos e leitor RSS/Atom
src/components/Imperio.tsx, ImperioPainel.tsx   torre, cidade e painel do Império
src/components/Camera.tsx  modo câmera (MediaPipe, cursor por pinça, desenho no ar)
src/lib/menu.ts, src/components/Trilho.tsx   menu único (Central, pilares e grupos)
src/lib/codigo.ts         código de honra, traços de caráter e métodos (/plano, /decidir...)
src/lib/ordens.ts, ordemTipos.ts   ordens aos agentes e entregas
src/lib/conexoes.ts, spotify.ts, google.ts, pc.ts   conexões (credenciais só no aparelho)
src/lib/cofre.ts, cofreCliente.ts, src/app/api/cofre/   cofre v2 (semente + frase de 24 palavras, Argon2id, prova de trabalho, migração do v1)
src/components/Cripto.tsx   painel de criptografia (hash, mineração, Argon2id, frase)
src/app/conectar/         retorno dos logins do Spotify e do Google
src/components/Conexoes.tsx  cofre, Spotify, YouTube, PC e instalação
src/lib/faisca.ts         faíscas ao tocar nos botões redondos
ponte/maximus_ponte.py    ponte local do PC (Python puro; copiada para public/ no build)
scripts/copiar-ponte.mjs  copia a ponte para public/ponte/
scripts/copiar-mediapipe.mjs   copia o WebAssembly do MediaPipe para public/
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
src/lib/legendas.ts         legendas: SRT, espalhar o roteiro no trecho, legenda de cada instante
src/lib/fabrica/            Fábrica: ideias, roteiro, e-book (EPUB/zip), curso, marketing, vendas, projeto salvo, pedidos à IA
src/lib/estudo/              Estudo de conteúdo: coleta pela API do YouTube, lista importada (TikTok etc.), análise de padrões
src/lib/producao/            produção de vídeo em 3 idiomas: idiomas, pesquisa, revisão, versões, pacote, VTT
scripts/voz-local.mjs       narração com voz aberta (espeak-ng/Piper) e legendas ajustadas
src/lib/fabrica/canais.ts   canais dark e de história: playbooks, ideias, roteiro, checagem
src/lib/agentesMetodo.ts    método de pensar, conferir e escalar de cada agente
src/lib/obsidian/           cofre do Obsidian (exportar .zip) e importação de notas
src/components/Fabrica.tsx, fabrica/   telas da Fábrica do Império
src/lib/apiguard.ts, chatguard.ts   portarias compartilhadas das rotas POST
src/lib/llmstream.ts, chatclient.ts conversa em fluxo (servidor e cliente)
src/app/api/chat/stream/, estudio/, fabrica/, imagem/, video/   rotas de IA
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
scripts/security-probe.mjs     ataques ao servidor (159 verificações)
scripts/browser-security.mjs   XSS, localStorage adulterado e celular, no navegador (Playwright, 77 verificações)
```

## Identidade e fé

O MAXIMUS é um projeto **cristão católico**, por decisão do autor. O prompt do sistema pede respeito à fé de cada pessoa e fidelidade à doutrina da Igreja Católica quando o assunto for fé, citando a fonte (Bíblia, Catecismo) quando possível, sem impor nada e sem puxar o tema fora de contexto; ele é companheiro, não substituto de padre ou diretor espiritual.

**Personalidade.** Leal, sereno e sincero; responde primeiro e explica só o necessário (pergunta simples, uma a três frases). Ama as pessoas e confia pouco em manchetes: separa fato, interpretação e opinião, de qualquer veículo. Raciocina no método escolástico (a questão real, a objeção mais forte, as razões em ordem, o que é certo, provável ou incerto), inspirado em Agostinho e Tomás de Aquino, sem imitar ninguém nem atribuir frases a pessoas reais. Não finge ter consciência ou sentimentos. O emblema (cruz latina em coroa de louros) vem do repositório do autor.

## Publicar

1. `npm i -g vercel && vercel` (ou conecte o repositório no painel da Vercel).
2. Em *Settings → Environment Variables*, adicione `AI_GATEWAY_API_KEY` (e, se quiser, `MAXIMUS_MODEL`).
3. Ative o **Vercel Firewall** com rate limiting para `/api/chat`, que dá o limite global que o contador em memória não dá.
4. O workflow `.github/workflows/ci.yml` roda tipos, testes, auditoria, build e a sonda de segurança a cada push.

## Aulas de nível universitário

**Aprendizado › Aula.** Cinco aulas de graduação escritas à mão e conferidas por contas (Cálculo I, Álgebra Linear, Probabilidade e Estatística, Algoritmos e Estruturas de Dados, Física I), cada passo com explicação falada, lousa com fórmulas, **exemplo resolvido passo a passo** e pergunta de verificação (`src/lib/aulaUni.ts`). O professor fala com a voz do navegador (Web Speech, custo zero, ligada por padrão, com pausar/pular/desligar); a legenda acompanha a fala. A sala 3D agora é limpa (lousa e atril, sem carteiras) e renderizada em alta resolução.

**Aula sob medida:** escreva o que quer aprender (“integrais por partes, nível faculdade, 30 minutos, com exercícios”). O pedido é interpretado (tema, nível, duração, foco) e, havendo modelo de IA configurado em Conexões → Conselho de IAs, a rota `/api/aula` pede a aula em JSON, valida com zod e a guarda neste navegador. Sem IA, abre a aula pronta mais próxima e avisa. Aulas geradas por IA podem conter erros e são marcadas como tal.

## Aula universitária, IA já ativa e medição real

- **Aula universitária (Aprendizado › Aula).** Digite um tema; o professor (modelo de linguagem) escreve uma aula de nível de faculdade em seções (motivação, definição, dedução, exemplo resolvido, erros comuns), com lousa grande (fórmulas em LaTeX/MathML), voz do professor pelo navegador e exercícios. O gabarito é conferido: um segundo modelo (outro, se houver) resolve os exercícios **sem ver a resposta** e o que divergir é descartado (`src/lib/aulaUni.ts`, `/api/aula`). Sem IA configurada, essa parte avisa e as aulas prontas continuam. A sala 3D da aula agora tem só lousa, giz e estante do professor, sem carteiras.
- **IA ativa sozinha.** Se o servidor tiver `GROQ_API_KEY`, `OPENROUTER_API_KEY`, `NVIDIA_API_KEY` ou `GEMINI_API_KEY` (todas grátis, sem cartão; veja `.env.example`), o app monta o conselho sem ninguém abrir Conexões: GPT-OSS 120B como juiz, modelo leve (GPT-OSS 20B) para pergunta simples, conselho para as difíceis e cadeia de reserva se um provedor estourar o limite. A configuração do navegador, quando existe, continua mandando mais.
- **Medir, não afirmar.** `npm run avaliar` roda a bateria ampla (`src/lib/bateriaAmpla.ts`, 36 questões em 10 áreas com conferência por máquina) em cada modelo configurado e no conselho, e grava `avaliacao/resultados/AAAA-MM-DD.{json,md}`. Sem chave, não mede nada e não escreve resultado. Não existe aqui nenhuma nota medida de "nível Claude": isso só sai depois de rodar com chaves reais.

### Treino adaptativo e revisão espaçada

Na aba **Aula**, a seção **Treino e revisão** gera exercícios **por código** (oito tópicos: derivadas, matrizes, probabilidade e Bayes, mecânica, química, microeconomia, contagem e complexidade, genética), com três níveis de dificuldade. A resposta certa é calculada pela mesma conta que gera o enunciado, então o gabarito não depende de modelo de IA. A dificuldade segue uma escada (dois acertos seguidos sobem, um erro desce) e cada tópico tem agendamento SM-2 (intervalos de 1, 6 dias e depois multiplicados pelo fator de facilidade). Concluir uma aula agenda a primeira revisão dos tópicos dela. O progresso fica só neste navegador (`maximus.pratica.v1`). Código em `src/lib/pratica.ts`, testes em `tests/pratica.test.ts`.

### Motor único de aula

Aulas escritas à mão (`src/lib/aulasProntas.ts`, nove de graduação e seis introduções), aulas criadas pela IA com exercícios conferidos por segunda leitura (`/api/aula`, `src/lib/aulaUni.ts`), aula pelo verbete da Wikipédia quando não há IA (`src/lib/aulaLivre.ts`) e a sala 3D com professor (`SalaDeAula.tsx`) passam todas pelo mesmo formato `Curso` e pela mesma tela (`Aula.tsx`).
