# Nós externos (modelos grandes fora do PC), custo R$ 0

Pedido do Borges (2026-12-17): GPT-OSS 120B, Nemotron 550B e outros não cabem no PC (7,9 GB de RAM, sem GPU); rodar em máquinas de fora, sem pagar.

## O que existe no código (testado)
- `motor/maximus_motor.py` classe `Nos`: nós fixos (nvidia, openrouter, groq, gemini) + nós que o DONO declara em `~/.maximus-motor.json` → `"nos"`. O navegador só escolhe entre os declarados; endereço e variável de chave nunca vêm do cliente.
- Segurança: base `https://` (ou `http://127.0.0.1` para túnel local); id não pode sobrescrever provedor fixo; chave só de variável de ambiente do PC (`env`), nunca devolvida (a lista só diz se a chave existe); timeout por nó (máx. 600 s); cancelamento por id (`/nos/cancelar`); fallback SEMPRE explícito (`tentativas` com nó, status e causa); se todos falham, erro 503 sem resposta inventada.
- Rotas: `GET /nos/listar`, `POST /nos/inferir`, `POST /nos/rotear`, `POST /nos/cancelar`. Site: painel "Nós externos" em Conexões.
- Testes: 8 pytest (servidor HTTP local no formato OpenAI = duplo de teste: prova auth, roteamento, fallback, cancelamento e validação; NÃO prova qualidade de modelo), 1 vitest do cliente, 1 E2E do painel (sem chave: diz a verdade).

Exemplo de nó próprio (ex.: uma VM sua com Ollama/vLLM atrás de HTTPS):
```json
"nos": [{"id": "oracle-vm", "tipo": "vm-gratis", "base": "https://SEU-HOST/v1", "env": "ORACLE_NO_CHAVE", "modelos": ["qwen2.5:14b"], "cota": "Always Free, 4 OCPU ARM / 24 GB", "timeout": 300}]
```

## Camadas gratuitas pesquisadas (números de fontes de terceiros; confirme nos painéis oficiais, mudam sem aviso)
| Camada | O que é | Limite relatado | Observação |
|---|---|---|---|
| OpenRouter modelos `:free` | API, modelos grandes (inclui Nemotron grande) | 20 req/min e 50 req/dia sem crédito comprado; limite por conta (várias contas/chaves NÃO somam e não devem ser usadas para burlar) | já é nó fixo |
| NVIDIA Build (NIM) | API de protótipo | ~40 req/min (só fóruns; moderador diz que não há aumento) | não é para produção; já é nó fixo |
| Groq | API, GPT-OSS 120B | limites por modelo/minuto/dia no painel da conta | já é nó fixo; não achei números verificáveis |
| Gemini API | API | limites no painel | já é nó fixo |
| Kaggle notebooks | GPU grátis (T4/P100), ~30 h/semana relatadas, sessões longas | cota flutuante | serve para jobs em lote; expor um servidor para fora depende dos termos da plataforma: NÃO verifiquei, não automatizei |
| Google Colab grátis | GPU sem cota garantida, ociosidade derruba | dinâmica | idem; sem garantia de disponibilidade |
| Oracle Always Free | VM ARM 4 OCPU / 24 GB, sem GPU | sempre grátis, mas pede cartão para abrir a conta | dá para modelos quantizados até ~14B (lento); "trial" com GPU NÃO é grátis |
| Hugging Face ZeroGPU | ~5 min de GPU/dia em conta grátis | pouco | só experimentos |

Conclusão honesta: modelos de 120B a 550B de graça hoje só chegam por API gratuita com cota (nós fixos). GPU grátis em Kaggle/Colab serve para lotes, não para atender o chat. Nenhum desses provedores foi chamado de verdade aqui (hosts bloqueados neste ambiente): medição real de latência/qualidade só no PC do Borges, com chave.

## O que só o Borges faz
1. Criar contas gratuitas (OpenRouter, NVIDIA Build, Groq, Gemini) e colocar as chaves como variáveis de ambiente do PC (`OPENROUTER_API_KEY`, `NVIDIA_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`), nunca no site nem em chat; reiniciar o motor.
2. Se quiser uma VM Oracle Always Free: criar a conta (exige cartão; ele decide) e me dizer; só então declaro o nó.
3. Rodar `python motor/maximus_motor.py --testar` e a qualificação (199/200 por rodada) com a chave presente.
