# Arquitetura (estado real em 12/12/2026)

## Camadas
| Camada | Onde | Observação |
|---|---|---|
| Interface | `src/components/*`, `src/app/page.tsx`, `redesign.css` | Next.js 16 (App Router), React 19, three/R3F; estado no navegador (`store.ts`, localStorage) |
| API | `src/app/api/{chat,agente,aula,books,cofre,estudio,fabrica,imagem,mcp,modelos,no,no3d,noticias,video,web}` | rotas serverless na Vercel; `apiguard.ts` (origem, taxa, tamanho) |
| Autenticação/autorização | **inexistente no servidor** | ver SECURITY_THREAT_MODEL (S-01) |
| Inferência | `cerebroia.ts` (provedores), `conselho.ts` (votação/debate/juiz), `llmstream.ts`, `llmlocal*.ts` (WebLLM no navegador) | chaves só no servidor (Vercel) |
| Agentes | `agents.ts`, `auxiliares.ts`, `organizacao/` (contrato, fila, execução, revisão), `agente/` (motor com ferramentas), `ciclo/` (autônomo, GitHub Actions) | ordens persistem no estado do navegador; ciclo persiste na branch `ciclo-dados` |
| Cognição | `cognicao/` (plano, camadas, falhas, métricas, bateria) | `docs/COGNICAO.md` |
| Memória | `neural/memoria.ts` (híbrida lexical+embeddings, navegador), `agente/diario.ts`, `ciclo/armazem.ts` | sem armazenamento durável no servidor |
| Extensões | `extensoes/` (PR #22: MCP, ganchos, plugins, projetos isolados) | plugins só porta de entrada |
| Mídia | `voz/`, `texturas.ts`, `geracao3d.ts`, `producao/`, `fabrica/` | Piper em `/voz`, Poly Haven, TripoSR no nó Kaggle |
| Ponte local | `ponte/` (Python, 127.0.0.1:47800), `maximo/` (CLI) | ações no PC com confirmação |
| Nó GPU | `kaggle/` | GPU gratuita sob cota; não contínua |

## Implantação
Vercel (produção em `maximus-virtus-honor.vercel.app`; a branch de produção da Vercel **não é `main`**, publicar exige passo manual). Cloudflare entra hoje **só como provedor de inferência** (Workers AI, `cerebroia.ts`); Workers/D1/KV/R2/Queues não são usados e seguem em avaliação como camada de coordenação. CI: `.github/workflows/ci.yml`; ciclo: `ciclo.yml`.

## Limites a respeitar (custo zero)
Funções serverless têm tempo limitado: sem processos longos nem Python no servidor; processamento pesado vai para o nó Kaggle ou para GitHub Actions. RAM de nós distintos **não** se soma (meta de 64 GiB e 240 GB: ver MODEL_REGISTRY e IMPLEMENTATION_BACKLOG, item de inventário).

## Decisões de arquitetura propostas (a implementar em PRs pequenos)
1. Portão de acesso do dono no `proxy.ts` (cookie assinado, Web Crypto), fechado por padrão quando o segredo existir.
2. Orçamento central no servidor (`src/lib/orcamento.ts`): teto diário por provedor e por regime, recusa com mensagem clara, contadores reais.
3. Regimes Rápido/Inteligente/Conselho/Full Power como política única sobre `conselho.ts` e `cognicao/`.
4. Registro de eventos do servidor (central de comando só com eventos reais).
