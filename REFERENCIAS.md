# Referências

Este arquivo diz, sem enfeite, de onde vem cada coisa do MAXIMUS e o que **não** foi feito.

## Código de outro repositório do mesmo autor

| Origem | O que veio | Onde está aqui |
|---|---|---|
| `borgesmaximus01-gif/Maximus` (Cloudflare Workers, privado, código do próprio autor) | Lista de **27 especialistas** e suas missões | `src/lib/agents.ts` |
| idem, `public/lab.js` | **Geometria e dados** dos modelos científicos (água, CO₂, metano, amônia, benzeno, DNA, Sistema Solar, sólidos de Platão, superfície), reescritos como dados puros + componentes React Three Fiber, com testes | `src/lib/atlas.ts`, `src/components/Atlas.tsx`, `tests/atlas.test.ts` |
| idem, `public/library.js` e `public/vendor/pdf*` | Ideia e configuração segura de **importar documentos** (limites, só texto, IndexedDB) e os arquivos vendorizados do pdf.js | `src/lib/docs.ts`, `src/components/Docs.tsx`, `public/vendor/` |
| idem, `PROMPT-MAXIMUS.md` | Requisitos: paleta (#04101C, #4FD8FF, #9BE8FF, #D8F1FF, #F2B544, #FF6B6B), fontes Chakra Petch + IBM Plex Sans, lista de testes de ataque | `src/app/globals.css`, `scripts/` |

**Ainda não portado** desse repositório: streaming com raciocínio visível, modo de voz "Jarvis" em tela cheia, Studio 3D por IA (cena a partir de JSON gerado pelo modelo; aqui existe um Estúdio 3D por comandos em português, sem IA, que só reaproveita a ideia de exportar GLB/OBJ), KaTeX, realce de sintaxe, geração de imagem. O texto de sistema desse repositório também afirma que o projeto "é cristão católico"; **isso não foi copiado**, por ser uma decisão de produto que cabe ao autor.

## Segurança (padrões seguidos)

Seguidos de memória, não consultados durante esta sessão: OWASP Cheat Sheet Series (Content Security Policy, CSRF Prevention, Input Validation, REST Security, Logging), OWASP ASVS (validação de entrada, tratamento de erros, cabeçalhos HTTP), OWASP Top 10 for LLM Applications (injeção de prompt, tratamento inseguro de saída, divulgação de dados). Cada defesa tem teste em `tests/`, `scripts/security-probe.mjs` ou `scripts/browser-security.mjs`.

## Projetos de chat de código aberto citados no prompt (open-webui, lobe-chat, LibreChat, vercel/ai-chatbot, chatbot-ui, arwes, agents-starter)

**Não foram estudados nesta sessão e nenhum código deles foi copiado.** O ambiente em que o MAXIMUS foi construído só alcança hosts liberados e eles não estavam na lista. Se o autor quiser essa comparação (e a conferência de licença de cada um), ela precisa ser feita à parte.

## Fontes de dados externas

- **Internet Archive** (`archive.org`, API de busca avançada): usada ao vivo, só para achar e linkar edições de acesso livre. Nada é copiado ou hospedado. Termos de uso: <https://archive.org/about/terms.php>.
- **Open Library** foi tentada e descartada: as conexões caíam no ambiente de desenvolvimento.

## Conteúdo educativo

Os resumos da Biblioteca (37 entradas, cada uma com autor e ano em `src/lib/library.ts`), os cursos da Aula e as perguntas do Atlas são texto próprio, escrito a partir de obras e diretrizes públicas (por exemplo: Clear, *Hábitos Atômicos*; Fogg; Lally et al.; Gollwitzer; Locke e Latham; Brown, Roediger e McDaniel, *Make It Stick*; Ebbinghaus; Organização Mundial da Saúde). Nenhum trecho foi copiado. São introduções, não substituem profissional de saúde, nutrição, educação física ou finanças. Os números e afirmações dos resumos foram escritos de memória e **não foram conferidos de novo contra as fontes nesta sessão**: confira antes de decidir algo importante.

## Bibliotecas

| Pacote | Licença |
|---|---|
| next, react, react-dom | MIT |
| three, @react-three/fiber, @react-three/drei, @react-three/postprocessing | MIT |
| postprocessing | Zlib |
| pdf.js (Mozilla, vendorizado em `public/vendor`, v. 2024) | Apache-2.0 (`public/vendor/PDFJS-LICENSE.txt`) |
| zod | MIT |
| @fontsource/chakra-petch, @fontsource/ibm-plex-sans | OFL-1.1 (fontes), autoconfiguradas, sem CDN |
| vitest, typescript, @types/* | MIT / Apache-2.0 |
| axe-core (só desenvolvimento) | MPL-2.0 |
