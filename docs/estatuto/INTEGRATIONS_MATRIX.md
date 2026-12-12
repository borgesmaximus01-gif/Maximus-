# Matriz de integrações (§13, §14, §41, §49, §63)

Regra: **API oficial primeiro; automação de navegador só quando os termos permitem; nada de CAPTCHA/autenticação contornados; OAuth com escopo mínimo e revogável; nenhum token no código.** Status: C comprovado local · P parcial · N não implementado · A depende do dono (consentimento/chave/verificação de identidade) · B bloqueado.

| Integração | Estado | Evidência / próximo passo |
|---|---|---|
| Spotify (OAuth PKCE) | P | `conexoes.ts`, `Conexoes.tsx`; precisa do clique de permissão do dono |
| YouTube Data API (leitura/estudo) | P | `estudo/youtube.ts`; publicação: A (cota e verificação de projeto) |
| Gmail / Drive / Calendar | N (A) | conector existe no ambiente de desenvolvimento do Claude, **não** no produto; produto exige OAuth próprio do Google (projeto, tela de consentimento). Próximo: leitura somente-leitura de Calendar com OAuth PKCE (B-13) |
| WhatsApp | N (A/B) | só "abrir conversa" em `fabrica/Vendas.tsx`; API oficial é paga/exige conta comercial verificada → **bloqueado a custo zero** para automação; manter manual |
| Instagram / TikTok / Kwai | N (A) | pesquisa manual (`estudo/`, listas de TikTok); publicação por API: TikTok exige auditoria do app; Instagram exige conta comercial/Meta app. Nada publicado |
| GitHub | P | ciclo autônomo via Actions (`ciclo/`), PRs feitos por sessões do Claude; ferramenta do Max para PR: N |
| Cloudflare | P | Workers AI como provedor de inferência; coordenação em Workers: avaliação |
| Vercel | P | hospedagem; publicar é passo manual (branch de produção ≠ main) |
| Microsoft Teams | N (A) | sem plano |
| MCP (cliente) | P | PR #22: `extensoes/mcp.ts`, `/api/mcp` (somente leitura, URL https pública, resultado como dado) |
| Navegador real (Playwright/Browser Use) | N | só `web/` (busca e leitor protegido). Playwright roda em testes, não como ferramenta do Max. Backlog B-14 (sandbox GitHub Actions) |
| n8n | N | self-host exige servidor; avaliar só se houver hospedagem grátis estável |
| Home Assistant | N (A) | depende de equipamento do dono |
| Ponte do PC | P | `ponte/maximus_ponte.py`, 127.0.0.1:47800, ações com confirmação |
| Nó Kaggle (GPU) | P | `kaggle/`; TripoSR e conselho; cota de GPU limitada |
| Importar ChatGPT/Claude/Gemini | N | manual por arquivo exportado: backlog B-22 (nada simulado) |

## Centro de integrações (§14)
Tela atual: `Conexoes.tsx` (Spotify/YouTube). Faltam: permissões concedidas por integração, última atividade, revogação, estado da conexão e emergência (revogar tudo). Backlog B-08.

## Restrições absolutas (verificadas por desenho)
Nenhuma rota do app move dinheiro, compra ou publica sem ação explícita do dono; ações no PC passam pela ponte com confirmação. Ganchos (PR #22) permitem bloquear/confirmar ferramentas.
