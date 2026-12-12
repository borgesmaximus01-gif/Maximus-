# Referências

Este arquivo diz, sem enfeite, de onde vem cada coisa do MAXIMUS e o que **não** foi feito.

## Código de outro repositório do mesmo autor

| Origem | O que veio | Onde está aqui |
|---|---|---|
| `borgesmaximus01-gif/Maximus` (Cloudflare Workers, privado, código do próprio autor) | Lista de **27 especialistas** e suas missões | `src/lib/agents.ts` |
| idem, `public/lab.js` | **Geometria e dados** dos modelos científicos (água, CO₂, metano, amônia, benzeno, DNA, Sistema Solar, sólidos de Platão, superfície), reescritos como dados puros + componentes React Three Fiber, com testes | `src/lib/atlas.ts`, `src/components/Atlas.tsx`, `tests/atlas.test.ts` |
| idem, `public/library.js` e `public/vendor/pdf*` | Ideia e configuração segura de **importar documentos** (limites, só texto, IndexedDB) e os arquivos vendorizados do pdf.js | `src/lib/docs.ts`, `src/components/Docs.tsx`, `public/vendor/` |
| idem, `public/jarvis.js` | Ideia do **modo Jarvis**: núcleo 3D (icosaedro em arame, anéis, barras em círculo) reagindo ao estado. Reescrito em React Three Fiber; a conversa por voz em si (ouvir, responder, falar, voltar a ouvir) é nova | `src/components/JarvisVoz.tsx`, `JarvisCore.tsx`, `src/lib/fala.ts` |
| idem, `public/logo.svg` | **Emblema** (cruz latina em coroa de louros), usado no topo, nos ícones e nas telas de erro. Usado com a autorização do autor nesta sessão | `src/components/Emblema.tsx`, `src/app/icon.svg`, `public/icon*` |
| idem, `src/prompts.js` | Princípio **"projeto cristão católico"**, adaptado com a ressalva de não puxar religião fora de contexto. Autorizado pelo autor nesta sessão | `src/lib/modes.ts` |
| idem, `public/math.js` e `public/highlight.js` (existem lá; **não foram lidos nem reaproveitados**) | Só a ideia: fórmulas LaTeX e realce de código nas respostas. A implementação daqui é nova e menor, sem as bibliotecas KaTeX/highlight.js | `src/lib/mdx.ts`, `src/components/Markdown.tsx`, `Codigo.tsx`, `tests/mdx.test.ts` |
| idem, `PROMPT-MAXIMUS.md` | Requisitos: paleta (#04101C, #4FD8FF, #9BE8FF, #D8F1FF, #F2B544, #FF6B6B), fontes Chakra Petch + IBM Plex Sans, lista de testes de ataque | `src/app/globals.css`, `scripts/` |

**Reescritas simplificadas** (a partir da ideia, sem copiar código): streaming com raciocínio visível, Studio 3D por IA e geração de imagem agora existem aqui (`/api/chat/stream`, `/api/estudio`, `/api/imagem`), mas só foram testados contra um provedor simulado, não contra um modelo real. O raciocínio mostrado é o rascunho da primeira etapa mais o campo de raciocínio que o provedor enviar. O modo Jarvis daqui usa a voz do navegador; não analisa o áudio do microfone.

## Segurança (padrões seguidos)

Seguidos de memória, não consultados durante esta sessão: OWASP Cheat Sheet Series (Content Security Policy, CSRF Prevention, Input Validation, REST Security, Logging), OWASP ASVS (validação de entrada, tratamento de erros, cabeçalhos HTTP), OWASP Top 10 for LLM Applications (injeção de prompt, tratamento inseguro de saída, divulgação de dados). Cada defesa tem teste em `tests/`, `scripts/security-probe.mjs` ou `scripts/browser-security.mjs`.

## Projetos de chat de código aberto citados no prompt (open-webui, lobe-chat, LibreChat, vercel/ai-chatbot, chatbot-ui, arwes, agents-starter)

**O código deles não foi estudado nem copiado.** O que entrou no MAXIMUS são **funções que esses projetos são conhecidos por ter**, reimplementadas do zero e do jeito do MAXIMUS: conversa em fluxo com raciocínio visível, agentes especializados com ordens e entregas (`src/lib/ordens.ts`), comandos com barra que acionam métodos (`/plano`, `/decidir`...), memória de documentos, sincronização entre aparelhos com cifragem no navegador e integrações por OAuth. Se o autor quiser portar algo específico de um deles, é preciso conferir a licença de cada um antes.

## Métodos inspirados nas habilidades "superpowers" (agentes de código)

Os métodos de `src/lib/codigo.ts` adaptam para a vida a ideia de habilidades que um agente segue passo a passo, como as do pacote *superpowers* (explorar ideias antes de criar, escrever o plano, depuração sistemática, verificar antes de dizer que terminou). O texto é próprio e voltado a metas pessoais; o exame de consciência vem da tradição inaciana.

## Código de honra

Os doze artigos se apoiam nas virtudes cardeais e teologais do **Catecismo da Igreja Católica** (CIC 1805-1829, 2427, 2468) e em passagens bíblicas indicadas por "cf." (Mt 5,37; Pr 15,22; Js 1,9; Hb 12,11; 1Cor 6,19; Cl 3,23; Lc 16,10; 2Tm 4,7; Pr 24,16; Pr 27,17; Mt 18,15; 1Cor 13; Ex 20; Sl 90,12; Ef 5,16; Mt 11,28). São paráfrases, não citações literais de uma tradução. Os "traços de caráter" descrevem virtudes que o autor admira em figuras públicas e personagens; o MAXIMUS não usa o nome nem imita a voz dessas pessoas.

## Conexões (documentação seguida, de memória)

- **Spotify Web API**: Authorization Code com PKCE para apps sem servidor, endpoints `/me/player/*`, `/search`, `/me/playlists`. Controlar a reprodução exige Premium.
- **Google OAuth 2.0 para apps da Web (fluxo implícito)** e **YouTube Data API v3** (`search`, `videos?myRating=like`), escopo `youtube.readonly`; player em `youtube-nocookie.com`.
- **Vercel Blob privado** (`@vercel/blob` 2.9: `get` com `access: "private"`, `put` com `allowOverwrite`).
- **Web Crypto**: HKDF-SHA-256 e AES-GCM de 256 bits. PBKDF2-SHA-512 com 210 mil iterações ficou só para ler e migrar cofres v1.
- **Private Network Access** (Chrome): a ponte responde ao preflight com `Access-Control-Allow-Private-Network: true`.

Nada disso foi testado contra contas reais nesta sessão; os testes usam respostas simuladas e servidor local.

## Criptografia do cofre v2 e do painel Criptografia (especificações seguidas, de memória)

A criptografia do Bitcoin é pública e documentada; não houve engenharia reversa. Foram usadas as especificações abertas e bibliotecas auditadas, sem inventar algoritmos próprios:

- **BIP39** (frase mnemônica: 256 bits de entropia + 8 bits de verificação = 24 palavras de 11 bits; lista oficial em português). Implementação: `@scure/bip39`.
- **Argon2id**, RFC 9106 (função de derivação com uso intenso de memória; parâmetros 64 MiB, 3 passagens, 1 via, próximos da segunda opção recomendada pela RFC e acima do mínimo da OWASP). Implementação em WebAssembly: `hash-wasm`.
- **HKDF**, RFC 5869, e **SHA-256**, FIPS 180-4 (pela Web Crypto do navegador).
- **Prova de trabalho**: a ideia do Hashcash (Adam Back, 2002) usada na mineração descrita no artigo do Bitcoin (Satoshi Nakamoto, 2008): achar um nonce cujo SHA-256 tenha N bits zero à frente. Aqui ela só encarece chamadas à API; não há moeda, bloco nem rede.
- **XChaCha20-Poly1305** (RFC 8439 + rascunho XChaCha, nonce de 192 bits) como camada interna e **AES-256-GCM** (NIST SP 800-38D) como camada externa. Preenchimento **Padmé** (Nikitin et al., *Reducing Metadata Leakage from Encrypted Files and Communication with PURBs*, 2019). Implementação: `@noble/ciphers`.
- **BIP39 vs. o cofre**: a semente do Bitcoin vira chave por PBKDF2-HMAC-SHA512 com 2048 iterações; no cofre a frase já é a semente de 256 bits (não precisa de alongamento) e é a **senha** que passa por Argon2id.

## Fontes de dados externas

- **Internet Archive** (`archive.org`, API de busca avançada): usada ao vivo, só para achar e linkar edições de acesso livre. Nada é copiado ou hospedado. Termos de uso: <https://archive.org/about/terms.php>.
- **Open Library** foi tentada e descartada: as conexões caíam no ambiente de desenvolvimento.
- **Feeds de notícias** (`src/lib/noticias.ts`): BBC News Brasil, g1, Agência Brasil, DW Brasil e Vatican News, pelos feeds RSS/Atom públicos de cada um. O app mostra título, data e link para o site do veículo; nenhum texto de matéria é guardado. Os endereços **não foram alcançáveis a partir do ambiente de desenvolvimento** e foram escritos a partir do que cada veículo publica; confira se algum mudar.
- **MediaPipe Gesture Recognizer** (Google): modelo `gesture_recognizer.task` baixado de `storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/` e servido do próprio site, Apache-2.0.

## Inspirações estudadas para esta versão

- **OpenJarvis** (Hazy Research, Stanford): assistente pessoal local-first. Serviu de referência de ideia (agentes que trabalham localmente, privacidade primeiro); nenhum código foi copiado.
- A estética "torre" (vidro, ouro, preto, cidade à noite) é inspirada no gênero de quartéis-generais de super-herói, sem reproduzir nenhuma marca, logotipo ou personagem.

## Conteúdo educativo

Os resumos da Biblioteca (51 entradas, incluindo clássicos como Agostinho, *Confissões*; Tomás de Aquino, *Suma Teológica*; Tomás de Kempis, *Imitação de Cristo*; Francisco de Sales; o Catecismo; a Regra de São Bento; Aristóteles; Marco Aurélio; Chesterton; Frankl; Dostoiévski; Guimarães Rosa; Camões e Sun Tzu, cada uma com autor e ano em `src/lib/library.ts`), os cursos da Aula e as perguntas do Atlas são texto próprio, escrito a partir de obras e diretrizes públicas (por exemplo: Clear, *Hábitos Atômicos*; Fogg; Lally et al.; Gollwitzer; Locke e Latham; Brown, Roediger e McDaniel, *Make It Stick*; Ebbinghaus; Organização Mundial da Saúde). Nenhum trecho foi copiado. São introduções, não substituem profissional de saúde, nutrição, educação física ou finanças. Os números e afirmações dos resumos foram escritos de memória e **não foram conferidos de novo contra as fontes nesta sessão**: confira antes de decidir algo importante.

## Redes neurais (aba Cérebro)

Implementadas do zero a partir de ideias publicadas; nenhum código ou peso de terceiros foi copiado.

- Retropropagação: Rumelhart, Hinton e Williams, "Learning representations by back-propagating errors" (1986). Verificada por diferenças finitas em `tests/neural-rede.test.ts`.
- Adam: Kingma e Ba, "Adam: A Method for Stochastic Optimization" (2014). Dropout: Srivastava et al. (2014).
- Embeddings: Mikolov et al., "Distributed Representations of Words and Phrases and their Compositionality" (2013), skip-gram com amostragem negativa.
- Recuperação: BM25 (Robertson e Zaragoza, 2009) combinado com similaridade de cosseno entre embeddings. Ativação em cascata: Collins e Loftus (1975).
- Hashing de características: Weinberger et al. (2009). PCA por iteração de potência e k-means (Lloyd) para o mapa 3D.
- Segurança do leitor da web: OWASP, Server-Side Request Forgery Prevention Cheat Sheet (bloqueio de IP privado/metadados, resolução de DNS fixada, revalidação de redirecionamentos). Wikipédia: API pública de busca (`action=query&list=search`), uso sujeito aos termos da Wikimedia.

## Bibliotecas

| Pacote | Licença |
|---|---|
| next, react, react-dom | MIT |
| three, @react-three/fiber, @react-three/drei, @react-three/postprocessing | MIT |
| postprocessing | Zlib |
| pdf.js (Mozilla, vendorizado em `public/vendor`, v. 2024) | Apache-2.0 (`public/vendor/PDFJS-LICENSE.txt`) |
| zod | MIT |
| @scure/bip39 (e sua dependência @noble/hashes) | MIT |
| @noble/ciphers | MIT |
| hash-wasm (Argon2id em WebAssembly) | MIT |
| @fontsource/cormorant-garamond, @fontsource/jost | OFL-1.1 (fontes), autoconfiguradas, sem CDN |
| @mediapipe/tasks-vision (WebAssembly copiado para `public/mediapipe/wasm` no build) e modelo `gesture_recognizer.task` | Apache-2.0 |
| vitest, typescript, @types/* | MIT / Apache-2.0 |
| axe-core (só desenvolvimento) | MPL-2.0 |

## Componente de interface de terceiros (affectUI)

`src/components/externos/affectui/tool-call-card.tsx` vem de `flohoeller/affectui` (MIT, © 2026 Florian Höller), item gratuito `tool-call-card`, copiado sem mudar a lógica; o aviso de licença está em `LICENSE-affectui.txt` na mesma pasta. A adaptação à paleta do MAXIMUS fica em `src/components/ChamadaFerramenta.tsx`. Avaliação completa dos demais candidatos: `docs/AVALIACAO-REFERENCIAS.md`.
