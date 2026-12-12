# Avaliação de bibliotecas do levantamento (decisão por item)

Fontes: `npm view` em 2026-12-12 (versão, licença, tamanho **descompactado no npm**, que não é o peso final no bundle; o peso real só se mede após integrar). Restrições do MAXIMUS: CSP com `style-src-attr 'none'` e Trusted Types (nada de `style=""` nem `innerHTML`), custo zero, 8 GB de RAM e celular.
Regra aplicada: integrar só o que ganha de uma implementação própria atual. **Resultado: nada novo foi integrado nesta rodada.**

| Item | Licença | Tamanho npm | Já temos | Decisão |
|---|---|---|---|---|
| Assistant UI (`@assistant-ui/react` 0.15) | MIT | 3,0 MB | Chat com streaming (`chatclient`/`llmstream`), pensamento recolhível, voz, anexos de texto | **Descartar** por ora. Traria runtime e estado próprios que duplicariam o `Shell`; o ganho (rolagem/atalhos) já existe. Reavaliar só se o chat for reescrito. |
| AI Elements (Vercel) | Apache-2.0 (registro shadcn) | n/d | — | **Descartar**: exige Tailwind + shadcn, que o projeto não usa. Servem de referência visual. |
| Streamdown 2.8 | Apache-2.0 | 143 KB | `Markdown.tsx` (68 linhas, sem HTML bruto) | **Testar isolado**: só vale se houver blocos incompletos quebrando durante o streaming. Verificar antes se usa `style=""`/`innerHTML` (CSP). Não medido. |
| Motion 15 | MIT | 1,1 MB | Animações CSS com `prefers-reduced-motion` | **Descartar** agora: nenhuma interação pedindo física/layout animation. Reavaliar com import mínimo (`LazyMotion`). |
| React Flow (`@xyflow/react` 13) | MIT | 1,3 MB | Escritório 3D dos agentes | **Testar isolado** para o grafo de delegação dos 53 agentes, carregado sob demanda. Risco não verificado: posiciona nós com estilos inline (CSP). |
| R3F + Drei | MIT | (já instalados) | Stage, Estúdio, Atlas | **Usar o que já há.** Agora o `Stage` monta só após interação/4 s. |
| Rapier (`@react-three/rapier` 2.2 + `@dimforge/rapier3d-compat`) | Apache-2.0 (Rapier); a licença do wrapper não veio no `npm view`: **conferir no repositório** | 0,3 MB + **15 MB** de WASM | Instrumentos do Laboratório sem física | **Testar isolado** só num experimento de física dedicado, sob demanda. 15 MB não entra no carregamento geral. |
| TanStack Virtual 3.14 | MIT | 65 KB | Listas curtas | **Descartar** por ora: as listas (chat, biblioteca) não chegam a centenas de itens renderizados. Reavaliar na Biblioteca grande. |
| Sonner 2.0 | MIT | 174 KB | `toast` próprio com "Desfazer" | **Descartar**: já resolve, sem dependência. |
| Radix (`react-dialog` 1.3, `dropdown-menu` 2.2) | MIT | 152 KB / 138 KB | `<dialog>` nativo (paleta, ajuda, gaveta) | **Descartar** (e cmdk, que depende deles): o `<dialog>` nativo já dá foco preso e Esc. Radix pode injetar estilos inline; não verificado. |
| shadcn/ui + CVA + Tailwind 4 | MIT / Apache-2.0 / MIT | 214 KB + 787 KB | `redesign.css` com tokens próprios sobre 1.400 linhas de CSS legado | **Descartar**: migrar tudo para Tailwind é reescrita sem ganho visível. Os tokens (`--ob-*`, `--au-*`, `--sp-*`) cumprem o papel. |
| Zustand / TanStack Query | MIT | 112 KB / — | Estado em `Shell` + localStorage | **Descartar**: sem servidor de dados; o gargalo é o `Shell` de 1.400 linhas, que se resolve extraindo contexto, não trocando de lib. |

Pendências de verdade (nada disso foi testado): Streamdown e React Flow sob a CSP estrita; licença do wrapper Rapier.
