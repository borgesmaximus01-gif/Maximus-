# Homologação — fases 1 a 3 (local, build de produção em `next start`)

Ambiente: Chromium headless do contêiner de desenvolvimento, **sem GPU** (WebGL por rasterizador de software). Local, não produção.

| Verificação | Resultado | Observação |
|---|---|---|
| `tsc --noEmit` | limpo | |
| Vitest | 894 testes passando (73 arquivos) | inclui organização, paridade, método da aula, perfis gráficos |
| `next build` | ok | |
| Home sem rolagem horizontal em 360, 390, 768, 1024, 1440, 1920 px | ok | 0 erros de console |
| axe-core (WCAG 2 A/AA), página inicial, mobile e desktop | 0 violações | só a home; as demais telas não foram varridas |
| Página do agente + delegação, ponta a ponta no navegador | ordem planejando → executando → revisando → concluída; revisão registrada como "indisponível (sem modelo)" | motor local, sem chave de IA |
| LCP / CLS (home) | LCP ≈ 0,3 s, CLS 0–0,016 | splash de 1,8 s não entra como LCP; medido sem GPU |
| INP | **não aprovado como medido**: 1,2–2,2 s por clique neste ambiente | o 3D roda em software (~7–11 fps); precisa ser medido num aparelho real |
| FPS do 3D | 7,0 (cinematográfico), 9,7 (equilibrado), 10,7 (econômico) em software | só a ordem entre perfis é informativa |

## O que NÃO foi feito (e por quê)
- Voz masculina original estilo JARVIS: depende de síntese neural gratuita e licenciada; hoje usa as vozes do navegador.
- Lousa com KaTeX/JSXGraph e linha do tempo de comandos validados: a lousa atual já sincroniza fala e quadro por "beats"; a linha do tempo estruturada não foi construída.
- Laboratórios 3D de nível AAA (Blender, PBR, KTX2, Rapier): pipeline não existe e depende de produção de ativos; nenhum modelo novo foi criado.
- Qualificação de 31.800 questões e as seis suítes originais: não executadas (exigem modelos e chaves que não existem neste ambiente).
- Catálogo OpenJarvis/Claude não conferido contra as fontes oficiais (sites fora da lista de rede).
