# Redesign, navegação e interface do MAXIMUS

Branch empilhada sobre o PR #15. Todos os números abaixo vieram de execuções reais neste ambiente (build de produção, Chromium headless).

## Auditoria do frontend (antes)
- Aplicação de página única: `Shell.tsx` (1.378 linhas) guarda `mode` + `tab` em estado; não há rotas.
- Menu antigo: 4 pilares + 4 grupos (Rotina, Aprendizado, Império, Oficina). Nenhum dos oito módulos pedidos existia como tal; o Conselho só aparecia dentro de Conexões; a Fábrica não tinha deep link por seção.
- Sem pesquisa universal, sem atalhos, sem retomada do último destino; trocar de módulo desmontava o Agente (perdia o texto digitado).
- Celular: menu virava 9 chips quebrando em 3 linhas; holograma ocupava 42 vh.
- Dois níveis de CSS sobrepostos (`globals.css`, 1.412 linhas, com "peles" sucessivas). Evitei reescrever: a nova camada `redesign.css` vem por último.
- Capturas "antes": `docs/capturas/redesign/antes/` (320–1920 px).

## O que foi implementado
| Item | Onde |
|---|---|
| Tokens (obsidiana 0–5, dourado 200–700, branco, espaço, raio, movimento, camadas, alvo de toque) | `src/app/redesign.css`; variáveis antigas agora apontam para eles |
| 8 módulos reais (Max, Conselho, Império, Imperium, Vibe Coder, Laboratórios, Mundo das Ideias, Assistente Pessoal) | `src/lib/modulos.ts`, `src/components/Trilho.tsx` |
| Paleta de comandos / pesquisa universal (Ctrl/⌘+K): módulos, ações, recentes, busca nas conversas, "Perguntar ao Max" | `Paleta.tsx`, `src/lib/paleta.ts` |
| Atalhos: Ctrl+K, `/`, `?`, `G`+letra | `Atalhos.tsx` |
| Histórico/retomada persistente (último destino + recentes) | `src/lib/navstore.ts` |
| Preservação de contexto (Agente e Fábrica permanecem montados) | `Shell.tsx` (`Mantido`) |
| Painel de conversa redimensionável (mouse, setas, persistido) | `Shell.tsx`, separador com `role="separator"` |
| Celular: doca inferior de 4 ações + gaveta com todos os módulos (alvos ≥ 48 px) | `Doca.tsx` |
| Chip do modelo ativo no compositor (estado real do Conselho) | `Shell.tsx` |
| Deep link para seções da Fábrica e para o cartão do Conselho | `Fabrica.tsx`, `ConselhoIA.tsx` |
| Correção axe em "Hoje" (nome acessível dos dias) | `Hoje.tsx` |

## Decisões de bibliotecas (licença, compatibilidade, peso)
- **cmdk (MIT)**: descartado. O rótulo oculto dele usa `style=""`, e a CSP do app tem `style-src-attr 'none'`: o rótulo ficaria visível. Paleta própria (~150 linhas), sobre `<dialog>` nativo.
- **react-resizable-panels, vaul, Sonner**: não adicionados. Separador próprio (30 linhas), gaveta com `<dialog>`, e já existe toast. Zero dependência de runtime nova.
- **@playwright/test 1.63.0 (Apache-2.0)**: devDependency, igual ao Playwright do ambiente.
- Skills/plugins (`npx skills add …`, `claude plugin install …`) rodam na máquina do Borges; **não foram executados aqui**. Comandos em `docs/SKILLS-E-PLUGINS.md`.

## Resultados medidos
- Vitest: 831 testes passam (65 arquivos), incluindo 9 novos de módulos/busca/navegação.
- Playwright (`npx playwright test`, build de produção): 24 testes passam — oito módulos visíveis; **todos os 35 destinos** abrem sem erro de console e ficam marcados como atuais; paleta; atalhos; persistência; painel; contexto preservado; 8 larguras (320, 360, 390, 430, 768, 1024, 1440, 1920) sem rolagem horizontal; gaveta; campo acima da doca.
- axe-core (WCAG 2.1 A/AA + best-practice): 0 violações graves em início desktop/mobile, paleta, gaveta e em cada um dos 35 destinos.
- Lighthouse 12 (headless, WebGL por software — ver ressalva):
  - Mobile: desempenho 38, acessibilidade 100, boas práticas 100, SEO 60; LCP 5,5 s, CLS 0,015.
  - Desktop: desempenho 54, acessibilidade 100, boas práticas 100, SEO 60; LCP 1,1 s, CLS 0,117.
  - Relatórios completos em `docs/auditorias/`.

## Metas NÃO atingidas (honesto)
- **Desempenho 90**: não atingido (38 mobile / 54 desktop). TBT enorme vem do holograma Three.js, aqui renderizado por CPU; em GPU real tende a ser menor, mas não medi. Próximo passo: adiar o `Stage` até interação/ocioso e reduzir o JS inicial.
- **CLS ≤ 0,1** no desktop: 0,117. Mobile ok.
- **LCP ≤ 2,5 s** no mobile: 5,5 s.
- **SEO 60**: causado por `robots: noindex` deliberado (app privado).
- Pendências do pedido original, não feitas nesta entrega: anexos no compositor do chat, Storybook, regressão visual, Lighthouse CI, reconstrução dos laboratórios com Rapier/React Flow (o Three/R3F já existente continua), TanStack/Zustand (não necessários). Avaliação manual de acessibilidade (leitor de tela) não foi feita.

## Capturas
`docs/capturas/redesign/` (antes/ e depois-home-*.png nas 8 larguras, gaveta mobile).
