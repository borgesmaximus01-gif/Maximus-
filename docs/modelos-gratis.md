# Provedores de IA grátis do Conselho (pesquisa de 11/12/2026)

Custo adicional: R$ 0,00. Todas as chaves são do próprio usuário, ficam só no navegador e o servidor apenas as repassa.
As cotas abaixo vêm de fontes secundárias (blogs e agregadores) e **mudam com frequência**: confirme no painel de cada provedor.

| Provedor | No app | Plano grátis (segundo as fontes) | Ressalvas |
|---|---|---|---|
| OpenRouter | sim | modelos `:free`; cerca de 20 req/min e 50 req/dia (1000/dia com US$ 10 de crédito) | Alguns provedores por trás dos `:free` podem treinar com os prompts |
| NVIDIA NIM | sim | acesso de avaliação (Nemotron, DeepSeek, Kimi…), sem cota numérica publicada | Termos de avaliação; modelos grandes podem travar ou sair do ar |
| Groq | sim | GPT-OSS 120B/20B, Llama, Qwen: ~30 req/min, ~1000 req/dia por modelo, sem cartão | Cotas por modelo e por organização |
| Google Gemini | sim | cota grátis do AI Studio | Dados do plano grátis podem ser usados para melhorar produtos Google |
| Cloudflare Workers AI | **novo** | 10.000 neurônios/dia, divididos entre todos os modelos (GPT-OSS 120B/20B, Kimi K2.5, Nemotron 3…) | Chave no formato `ID_DA_CONTA:TOKEN`; fontes divergem se o Kimi está no plano grátis |
| Mistral | **novo** | “Free mode”: Large, Small, Magistral… sem cartão; limites não publicados em números | Pode usar as conversas para treino: não enviar dados sensíveis |
| Cerebras | **não incluído** | O plano grátis contínuo acabou; só crédito de teste de US$ 5 por 30 dias | Não cumpre a regra de custo zero permanente |
| GitHub Models | não incluído | Cota ligada à assinatura do Copilot e a lista de espera | Depende de plano pago |
| Cohere | não incluído | Chave de teste só para uso não comercial | Não serve ao Imperium (negócio) |

## Como o catálogo se mantém atualizado

* `POST /api/modelos` pergunta ao provedor, com a chave do usuário, quais modelos ele oferece agora (endereço fixo por provedor, sem SSRF) e devolve só modelos de chat com nome válido. No OpenRouter só conta como grátis quem tem preço zero ou sufixo `:free`.
* O botão **Pesquisar modelos novos agora** (e a opção de 24 h) guarda o resultado em `maximus.modelos.v1`. Modelos novos aparecem como opções (“achado agora”) e, com **Adicionar sozinho**, os melhores entram no conselho.
* As listas fixas em `cerebroia.ts` são só sugestões iniciais; o catálogo vivo é a fonte da verdade e o botão **Testar os modelos** confirma quais respondem de verdade.

## Roteamento e fallback

* `classificarTarefa` separa código, contas, texto criativo, conversa rápida, texto longo e geral. `ordenarPorTarefa` pontua cada modelo pelo nome (porte, se raciocina, se é de código). **É heurística para ordenar candidatos, não benchmark**; quem mede é a Bateria de testes.
* Com “Roteamento por tarefa”, chamam-se até 4 vozes (uma por família primeiro); as demais viram reservas. O juiz escolhido sempre participa.
* Fallback explícito: voz que cai (429, 5xx, 404, prazo) é trocada por uma reserva de provedor já em uso (nenhuma chave extra viaja). Se o juiz cair, a próxima voz escreve a síntese. Cada troca aparece em “Como pensei” e no campo `trocas` do evento final; `modelos` lista “provedor · modelo” de quem respondeu de verdade.

## Voz

Melhor voz do aparelho (neurais “Natural” do Edge, “Google” do Chrome, “Aprimorada” da Apple), fala em frases, escolha de idioma (pt/en/es), timbre, velocidade e interrupção por voz com fones. Candidato para uma próxima etapa (não implementado, não testado aqui): voz neural local no navegador (por exemplo Kokoro via WebGPU/WASM), que exige baixar um modelo de dezenas de MB.
