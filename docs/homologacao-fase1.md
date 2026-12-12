# Homologação — fases 1 a 3 (local, build de produção em `next start`)

Ambiente: Chromium headless do contêiner de desenvolvimento, **sem GPU** (WebGL por rasterizador de software). Local, não produção.

| Verificação | Resultado | Observação |
|---|---|---|
| `tsc --noEmit` | limpo | |
| Vitest | 922 testes passando (80 arquivos) | inclui organização, paridade, método da aula, perfis gráficos |
| `next build` | ok | |
| Home sem rolagem horizontal em 360, 390, 768, 1024, 1440, 1920 px | ok | 0 erros de console |
| axe-core (WCAG 2 A/AA), página inicial, mobile e desktop | 0 violações | só a home; as demais telas não foram varridas |
| Página do agente + delegação, ponta a ponta no navegador | ordem planejando → executando → revisando → concluída; revisão registrada como "indisponível (sem modelo)" | motor local, sem chave de IA |
| LCP / CLS (home) | LCP ≈ 0,3 s, CLS 0–0,016 | splash de 1,8 s não entra como LCP; medido sem GPU |
| INP | **não aprovado como medido**: 1,2–2,2 s por clique neste ambiente | o 3D roda em software (~7–11 fps); precisa ser medido num aparelho real |
| FPS do 3D | 7,0 (cinematográfico), 9,7 (equilibrado), 10,7 (econômico) em software | só a ordem entre perfis é informativa |

## Fase 4 — voz neural, texturas, linha do tempo da lousa, imagem→3D (implementado, **não verificado em aparelho**)

A rede do ambiente de desenvolvimento não alcança Hugging Face, CDNs de modelos, Poly Haven nem o Kaggle: o que foi testado é a lógica, com o carregamento SIMULADO. Nada abaixo foi ouvido, visto ou executado numa GPU.

| Item | Onde | Testado (simulado) | Não verificado |
|---|---|---|---|
| Voz neural aberta (Piper via `@diffusionstudio/vits-web`, MIT), frase por frase, queda para a voz do navegador | `src/lib/voz/neural.ts`, ligada em `useSpeech` e `JarvisVoz` | `tests/voz-neural.test.ts`: desligada, ligada, falha ao carregar, falha no meio (o resto sai na voz do aparelho), parar, texto vazio | download real do modelo (dezenas de MB), qualidade, latência, CSP com os CDNs, celular |
| Texturas abertas CC0 (Poly Haven) no Estúdio, queda para o material atual | `src/lib/texturas.ts`, `EstudioScene`, seletor "Acabamento" | `tests/texturas.test.ts`: URL segura, cache, falha desliga, tempo esgotado | nomes dos ativos, CORS do servidor, aparência |
| Linha do tempo da lousa: comandos validados (narrar, quadro, fórmula, gráfico, modelo 3D, câmera, limpar), estado reconstruído em qualquer instante | `src/lib/aula/linhaDoTempo.ts` | `tests/linha-do-tempo.test.ts`: validação, recusa de comandos perigosos, avançar/voltar/pular, todos os passos de todos os cursos viram linhas válidas | a sala (`Aula.tsx`) agora é conduzida por ela (quadro e gráfico vêm de `estadoEm`); conferido no navegador: aula de Cálculo, gráfico aparece, 0 erros de console. Instante vem da fala estimada, não da duração real da voz |
| Imagem→GLB: rota `/maximus/3d` no nó Kaggle (TripoSR, MIT), rota `/api/no3d`, botão no Estúdio (baixa o GLB) | `kaggle/maximus_kaggle_node.py`, `src/app/api/no3d/route.ts`, `src/lib/geracao3d.ts` | Python: 4 testes (gerador falso, validação, falhas, rota HTTP/401/501); TS: 3 testes | execução do TripoSR numa GPU, qualidade, tempo; o GLB gerado aparece no palco (leitura por `GLTFLoader.parseAsync`, testada com um GLB mínimo; não com um modelo real do TripoSR) e pode ser baixado |

Voz neural e texturas ligam sozinhas, sem configurar nada, porque a CSP agora abre por padrão exatamente cdnjs.cloudflare.com, cdn.jsdelivr.net (voz) e dl.polyhaven.org (texturas). `NEXT_PUBLIC_VOZ_NEURAL=0` e `NEXT_PUBLIC_TEXTURAS_ABERTAS=0` desligam e fecham esses hosts. Risco conhecido: com `strict-dynamic` na CSP os hosts de script são ignorados pelo navegador, então o carregamento do ONNX Runtime dentro do worker pode ser bloqueado; se for, a queda automática mantém a voz do aparelho (não verificado). O nó Kaggle só abre a rota 3D com `--triposr <pasta>` (ou `MAXIMUS_TRIPOSR`). O build precisou de um alias do `fs` para vazio no navegador (`next.config.ts`), porque o pacote da voz traz um ramo de Node.

## O que NÃO foi feito (e por quê)
- Voz masculina original estilo JARVIS: a neural aberta usa vozes Piper existentes (pt_BR-faber-medium); não há voz própria nem ajuste de estilo.
- Lousa com JSXGraph: substituída por plotador SVG próprio (KaTeX entrou como reserva). 
- Laboratórios 3D de nível AAA (Blender, PBR, KTX2, Rapier): pipeline não existe e depende de produção de ativos; nenhum modelo novo foi criado.
- Qualificação de 31.800 questões e as seis suítes originais: não executadas (exigem modelos e chaves que não existem neste ambiente).
- Catálogo OpenJarvis/Claude não conferido contra as fontes oficiais (sites fora da lista de rede).

## Fase 5 — extensões e voz sem CDN (ligadas ao app; ver nota de ligação abaixo)

| Item | Onde | Testado | Falta |
|---|---|---|---|
| Cliente MCP (protocolo) | `src/lib/extensoes/mcp.ts` | URL https pública, JSON-RPC, validação de argumentos, confirmação, resultado como dado, tudo com transporte simulado | rota de servidor com checagem de DNS, tela de cadastro, servidor MCP real |
| Ganchos (hooks) | `src/lib/extensoes/ganchos.ts` | bloquear > confirmar > liberar, condição por argumento, formato inválido | ligar ao executor de ferramentas, tela |
| Plugins (só a porta de entrada) | `src/lib/extensoes/plugins.ts` | licença, procedência GitHub, hash, permissões, entra desligado | nenhum código de plugin é carregado; execução exige isolamento verificado |
| Projetos isolados | `src/lib/extensoes/projetos.ts` | contexto só do projeto ativo, notas como dado | tela, ligar ao prompt, arquivos por projeto |
| Voz neural sem CDN | `scripts/copiar-voz.mjs`, `urlLocal` em `src/lib/voz/neural.ts` | reescrita de URL; build serve `/voz/*.wasm` com `application/wasm` (conferido por curl) | execução real do Piper no navegador; a CSP usa Trusted Types e `strict-dynamic`, o que pode barrar o ONNX Runtime (aí a voz do aparelho assume) |

cdnjs e jsDelivr saíram da CSP: ONNX Runtime e fonemizador vêm de `/voz` (copiados no build; `public/voz` não é versionado). Os pesos da voz continuam vindo do Hugging Face.

### Nota de ligação das extensões (Fase 5b)
- Painel "Extensões" na aba Agente (projetos, ganchos, servidores MCP, plugins) e seletor de projeto no topo; dados em localStorage.
- Ganchos avaliados no laço do agente (`src/lib/agente/motor.ts`); MCP via `/api/mcp` e ferramenta `mcp_chamar` (somente leitura); contexto do projeto enviado ao chat e ao agente como dado.
- Evidência: tsc limpo, vitest 953 passando, `next build` ok, Playwright em Chromium headless com 0 erros de console (criar projeto, gancho, servidor MCP, plugin MIT aceito e GPL recusado).
- Não verificado: servidor MCP real, modelo real com ganchos, voz neural em navegador real, texturas, TripoSR em GPU.
