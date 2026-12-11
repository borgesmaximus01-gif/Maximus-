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

**Não foram estudados nesta sessão e nenhum código deles foi copiado.** O ambiente em que o MAXIMUS foi construído só alcança hosts liberados e eles não estavam na lista. Se o autor quiser essa comparação (e a conferência de licença de cada um), ela precisa ser feita à parte.

## Fontes de dados externas

- **Internet Archive** (`archive.org`, API de busca avançada): usada ao vivo, só para achar e linkar edições de acesso livre. Nada é copiado ou hospedado. Termos de uso: <https://archive.org/about/terms.php>.
- **Open Library** foi tentada e descartada: as conexões caíam no ambiente de desenvolvimento.

## Conteúdo educativo

Os resumos da Biblioteca (37 entradas, cada uma com autor e ano em `src/lib/library.ts`), os cursos da Aula e as perguntas do Atlas são texto próprio, escrito a partir de obras e diretrizes públicas (por exemplo: Clear, *Hábitos Atômicos*; Fogg; Lally et al.; Gollwitzer; Locke e Latham; Brown, Roediger e McDaniel, *Make It Stick*; Ebbinghaus; Organização Mundial da Saúde). Nenhum trecho foi copiado. São introduções, não substituem profissional de saúde, nutrição, educação física ou finanças. Os números e afirmações dos resumos foram escritos de memória e **não foram conferidos de novo contra as fontes nesta sessão**: confira antes de decidir algo importante.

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
| @fontsource/cormorant-garamond, @fontsource/ibm-plex-sans | OFL-1.1 (fontes), autoconfiguradas, sem CDN |
| vitest, typescript, @types/* | MIT / Apache-2.0 |
| axe-core (só desenvolvimento) | MPL-2.0 |
