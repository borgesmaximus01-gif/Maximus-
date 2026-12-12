# Registro de modelos

Fonte no código: `src/lib/cerebroia.ts` (provedores e modelos sugeridos), `catalogo*.ts`, `modelos.ts` (heurísticas de nome), `trio1t.ts`, `ciclo/roster.ts` (grátis do ciclo). Chaves **só na Vercel** (`NVIDIA_API_KEY` confirmada pelo dono); nunca pedir em chat.

Campos que o §5 exige e **ainda não estão no registro tipado** (item B-04): licença, parâmetros totais/ativos, contexto, ferramentas, cota, política de dados, latência medida. A tabela abaixo é o que o repositório e `docs/modelos-1t.md` afirmam; "confirmado" só vale após chamada real.

| Modelo (id usado no código) | Provedor | Parâmetros (fonte do repo) | Situação |
|---|---|---|---|
| `nvidia/nemotron-3-ultra-550b-a55b` | NVIDIA Build / OpenRouter (`:free`) | 550B, 55B ativos | principal; disponibilidade a medir |
| `nvidia/nemotron-3-super-120b-a12b` | NVIDIA / OpenRouter / Cloudflare | 120B, 12B ativos | catalogado |
| `moonshotai/kimi-k2-instruct`, `moonshotai/kimi-k2:free`, `@cf/moonshotai/kimi-k2.5` | NVIDIA / OpenRouter / Cloudflare | 1T, 32B ativos | catalogado; MIT modificada (conferir) |
| `moonshotai/kimi-k3` | NVIDIA / OpenRouter (pago) | 2,8T | **fora do ciclo** (pago); NVIDIA avisa que pode sair do ar |
| `inclusionai/ling-2.6-1t:free` | OpenRouter | 1T | janela grátis limitada |
| `deepseek-ai/deepseek-v4-pro-0813` | NVIDIA (teste) | ~1,6T (fontes divergem 1T/1,6T) | pode travar; termos de avaliação |
| `openai/gpt-oss-120b` / `20b` | Groq, OpenRouter, Cloudflare, NVIDIA | 120B / 20B | catalogados (Apache 2.0) |
| Gemini Flash, Mistral, Qwen3, Llama 3.3, Gemma 4 | Gemini, Mistral, Groq, OpenRouter | variam | auxiliares |
| LLM no navegador (WebLLM) | local | pequeno | sem chave; capacidade limitada |

## Pendências de identificação (§5, §63)
- **Três modelos de ~1T: identificados** (PR #17, `src/lib/trio1t.ts`, confirmado pelo coordenador): Kimi K2 (OpenRouter/NVIDIA/Cloudflare), Ling 2.6 1T (OpenRouter) e DeepSeek V4 Pro (NVIDIA). Disponibilidade grátis só se confirma por chamada real.
- **"Modelo de ~140–145B"**: nenhum modelo nesse tamanho está catalogado. Candidato não confirmado; registrar como não identificado.
- **Dois repositórios 3D** do dono: TripoSR foi adotado no lugar de "Scooter" (não identificado). TRELLIS/Hunyuan3D/Pixal3D avaliados em `docs/geradores-3d.md`.

## Orçamento e cotas
Teto por provedor só existe no ciclo (`ciclo/config.json`). **Falta o orçamento no caminho interativo** (B-02). Os planos grátis mudam semanalmente: só chamada real confirma (botão "Testar os modelos").

## Capacidade (§59) — inventário real, sem somar nós
RAM/armazenamento: nenhum recurso de 64 GiB/240 GB está provisionado pelo repositório. Vercel Hobby, GitHub Actions e Kaggle são efêmeros e separados. **Não declarar capacidade agregada.** Inventário medido: B-12.
