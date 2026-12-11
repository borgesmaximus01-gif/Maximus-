# Chaves grátis e como medir o Max

Sem chave de IA o Max responde só com o núcleo local (regras e calculadoras), e nenhuma medição de qualidade é possível. Todas as chaves abaixo são grátis e sem cartão (confira na tela de cada serviço, que muda com o tempo). **Só a da Groq já basta para começar.** Nunca cole uma chave em chat, issue, PR ou commit.

## 1. Groq (obrigatória: dá o GPT-OSS 120B e 20B)
1. Entre em https://console.groq.com e faça login (Google, GitHub ou e-mail).
2. Menu **API Keys** → **Create API Key** → dê um nome (ex.: `maximus`) → **Submit**.
3. Copie a chave agora (ela só aparece uma vez). Começa com `gsk_`.
4. Variável: `GROQ_API_KEY`.

## 2. OpenRouter (recomendada: Nemotron 3 Ultra, Kimi K2 e Ling grátis)
1. https://openrouter.ai → **Sign in**.
2. Menu da conta → **Keys** → **Create Key** → nome `maximus` → **Create**. Copie (começa com `sk-or-`).
3. Os modelos com sufixo `:free` têm limite diário baixo. Não compre créditos (o projeto é custo R$ 0).
4. Variável: `OPENROUTER_API_KEY`.

## 3. NVIDIA (opcional: Nemotron e DeepSeek direto)
1. https://build.nvidia.com → **Login** (conta NVIDIA; pode pedir confirmação por e-mail ou celular).
2. Menu da conta → **API Keys** (ou abra https://build.nvidia.com/settings/api-keys) → **Generate API Key**. Começa com `nvapi-`.
3. Variável: `NVIDIA_API_KEY`.

## 4. Google Gemini (opcional)
1. https://aistudio.google.com/apikey → entre com a conta Google.
2. **Create API key** → escolha ou crie um projeto → copie (começa com `AIza`).
3. Variável: `GEMINI_API_KEY`.

## Onde colocar (para o Max já nascer ativo, sem mexer no app)
**Na Vercel:** projeto do Maximus → **Settings** → **Environment Variables** → para cada chave, **Key** = o nome da variável, **Value** = a chave, marque Production e Preview → **Save** → **Deployments** → no último, **Redeploy**.
Atenção: o repositório está ligado a um projeto da Vercel chamado `maximus-virtus-honor`. Confirme que é o projeto certo do Maximus antes de colocar chaves nele.

**No seu computador (para medir):** crie o arquivo `.env.local` na raiz do repositório (ele é ignorado pelo git) com as linhas `GROQ_API_KEY=...` etc.

## Medir (nada é inventado: sem chave, nada roda e nada é gravado)
```bash
npm install
npm run avaliar                                   # bateria ampla de 36 questões, cada modelo e o conselho
MAXIMUS_QUAL_N=40 npm run qualificar              # treino: 40 questões geradas, 10 casos críticos, 8 abertas
MAXIMUS_QUAL_ESTRATEGIAS=direto,voto3,revisado MAXIMUS_QUAL_N=40 npm run qualificar   # compara as estratégias
MAXIMUS_QUAL_CONJUNTO=regressao npm run qualificar   # antes de mudar prompt ou rota: não pode piorar
MAXIMUS_QUAL_CONJUNTO=avaliacao npm run qualificar   # a nota que conta: 3 rodadas de 200, 99,5% e zero falhas críticas
```
Resultados: `avaliacao/resultados/registro.jsonl` (uma linha por rodada, com modelo, estratégia, versão do prompt e hash do conjunto) e um relatório `qualificacao-<conjunto>-<data>.md`.

## Como usar o resultado
1. Rode em **treino** com as três estratégias e veja qual rende mais por modelo.
2. Ajuste o prompt (`src/lib/modes.ts`) ou a rota (`src/lib/conselho.ts`) só olhando o treino.
3. Rode **regressão**: se piorou, desfaça.
4. Só então rode **avaliação**. Ela é a nota; não ajuste nada olhando para ela.

## Limites que precisam ficar claros
- Cada rodada de 200 questões é de 200 a 600 chamadas por modelo e estratégia. A cota grátis pode acabar no meio; use `MAXIMUS_QUAL_N` menor e continue noutro dia. Rodada incompleta aparece como "sem resposta" e conta como erro.
- A qualificação de 53 agentes (600 questões cada, 31.800 avaliações) exige conjuntos de teste por especialidade, que ainda não existem. O que existe agora é a base: geradores, casos críticos, juiz independente, registro e critério de aprovação, aplicados ao modelo. As provas por agente vêm depois, por cima dessa base.
- Questões geradas medem raciocínio e cálculo, não conhecimento aberto. As 8 perguntas abertas, com juiz independente, são indício e não prova.
