# Modelos de ~1T no conselho, parâmetros por tarefa e o que NÃO dá para fazer (12/12/2026)

## Leitura honesta do pedido
* **Treinar ou ajustar os pesos de modelos de 1 trilhão de parâmetros não é possível a custo zero.** São centenas de GPUs de ponta. O que o Maximus faz é **chamar** esses modelos (pelas cotas grátis) e **combinar** as respostas: votação, revisão cruzada (debate) e um juiz de família diferente das vozes.
* **"Superar o Claude" não está provado e não é afirmado aqui.** Não há medição Maximus × Claude: o repositório não tem chave de nenhum provedor, então nenhuma nota nova foi gravada. A bateria ampla (36 questões de contas e lógica) mede, quando houver chaves, o conselho contra cada modelo sozinho (`npm run avaliar`).
* "Juntar 3 modelos de 1T **e o resto**" foi implementado como: 3 vozes de ~1T de famílias distintas + as demais vozes preferidas (uma por família) + juiz independente, no máximo 6 membros (`MAX_MEMBROS`).

## Os três de ~1T (pesquisa em fontes secundárias; confirmar no painel de cada provedor)
| Família | Modelo | Tamanho | Licença (segundo as fontes) | Onde chamar |
|---|---|---|---|---|
| Kimi | Kimi K2 (Moonshot) | 1T, 32B ativos (MoE) | MIT modificada, atribuição só em uso muito grande ([arXiv](https://arxiv.org/pdf/2507.20534)) | OpenRouter `moonshotai/kimi-k2:free` (não confirmei que continua no ar), NVIDIA `moonshotai/kimi-k2-instruct`, Cloudflare `@cf/moonshotai/kimi-k2.5` |
| Ling | Ling 2.6 1T (inclusionAI) | 1T (MoE) | MIT (Ling-1T) | OpenRouter `inclusionai/ling-2.6-1t:free` (janela grátis limitada, verificada por terceiros em abril/2026: [Novita](https://blogs.novita.ai/ling-2-6-1t-novita-ai/)) |
| DeepSeek | DeepSeek V4 Pro | ~1,6T (fontes divergem entre 1T e 1,6T) | MIT segundo a fonte mais recente; outra cita Apache 2.0 | NVIDIA `deepseek-ai/deepseek-v4-pro-0813` (endpoint de teste grátis, sujeito aos [termos de avaliação](https://docs.api.nvidia.com/nim/reference/deepseek-ai-deepseek-v4-pro); pode travar) |

Kimi K3 (2,8T) segue no catálogo, mas é da mesma família do K2 e não entra no trio (três opiniões, não duas). Limites do plano grátis do OpenRouter: ~20 req/min e ~50/dia (1000/dia com US$ 10 de crédito). **Mudam toda semana**; só uma chamada real confirma (botão "Testar os modelos").

Uso: variável de ambiente `MAXIMUS_TRIO_1T=1` no servidor (com `OPENROUTER_API_KEY`, `NVIDIA_API_KEY` e `GROQ_API_KEY`). Sem a chave de um provedor, aquela voz **não entra** (nada é simulado); `montarTrio1T(...).faltam` diz qual chave falta.

## Parâmetros por tarefa
`src/lib/parametros.ts`: temperatura e `top_p` por tarefa (contas e código frios, texto criativo quente) e juiz mais frio que as vozes. **Os valores são "padrão" (hipótese), não resultado de medição.** São aplicados em `rotearConselho`, em cópias das vozes; sem perfil o comportamento anterior (0,6 fluxo, 0,4 chamada única) permanece.

Medir: `npm run avaliar:parametros` (precisa de chave) varre temperatura × `top_p` na bateria de contas e só **sugere** trocar o padrão se o melhor ganhar por 3 ou mais questões e as chamadas não tiverem falhado (>10% de falha invalida). Quem aprova copia os números para `src/lib/perfis-medidos.json`. Código, texto criativo e conversa **não têm bateria automática**: seguem no padrão até existir uma.

## Ajuste fino (LoRA) de modelo pequeno
Não feito. Exige (a) dados de treino do próprio Borges, que não estão no repositório, (b) conferir os termos de uso da GPU grátis do Kaggle (PR #13) e do modelo-base e (c) avaliação antes/depois na mesma bateria. Fica pendente até haver dados e chaves.

## O que depende do Borges
1. Criar as chaves grátis (OpenRouter, NVIDIA Build, Groq) e pôr nas variáveis do servidor.
2. Rodar `npm run avaliar` e `npm run avaliar:parametros` e commitar `avaliacao/resultados/`.
3. Só então comparar conselho × modelo sozinho × qualquer outro modelo.
