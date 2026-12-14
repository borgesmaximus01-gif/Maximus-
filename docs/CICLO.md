# Ciclo autônomo dos agentes (22 h de trabalho, 2 h de aprendizado)

Código: `src/lib/ciclo/`. Execução: `scripts/ciclo.mts` e `.github/workflows/ciclo.yml`. Testes: `tests/ciclo.test.ts`.

## O que roda sozinho, sem o computador do dono
Só o que roda no **GitHub Actions** (grátis em repositório público): a cada 20 min o fluxo `Ciclo dos agentes` executa **um tick** do orquestrador, grava estado e log na branch `ciclo-dados` e termina. Não há processo ligado 22 h: são ~66 execuções curtas por dia no horário de trabalho.

- Fica **desligado** até o dono criar a variável do repositório `CICLO_ATIVO=1` e os segredos `MAXIMUS_CICLO_CHAVE` (gere com `npm run ciclo -- chave`) e ao menos uma chave grátis (`OPENROUTER_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`, `NVIDIA_API_KEY`).
- O agendamento do GitHub é **melhor esforço**: atrasa minutos e é desativado se o repositório ficar 60 dias sem atividade. O fluxo só dispara a partir da branch padrão.
- **"22 h por dia" significa disponibilidade, não 53 agentes pensando sem parar.** O que limita o trabalho real são as cotas grátis dos provedores. Padrões em `config.json` (conservadores, confira os termos vigentes): 240 chamadas/dia no total, 8 por agente, 40 OpenRouter, 100 Groq, 100 Gemini, 60 NVIDIA. Cotas esgotadas = tarefas ficam pendentes e o log registra o bloqueio. Nada é simulado.
- Só modelos grátis (lista em `roster.ts`); modelos pagos do catálogo (Kimi K3, DeepSeek V4 Pro, K2 Thinking) estão fora. Custo adicional: R$ 0,00. Tempo de Actions em repositório **privado** passaria dos 2.000 min/mês grátis; mantenha o repositório público ou aumente o intervalo.

## Janela do dia
Descanso de 2 h (padrão 03:00–05:00, America/Sao_Paulo; `descansoInicio`/`descansoMin` em `config.json`). No descanso **não há trabalho novo**: cada agente revisa o próprio log das últimas 24 h, estuda o próximo trecho do material em `material/<arquivo>.md` (primeira linha `agente: <id>`) e grava até 3 lições (fato ou hipótese) em `memoria/<agente>.md`, com o número do log e o modelo de origem. Agentes sem atividade nem material não gastam cota. Uma vez por dia roda a **regressão estrutural** (sem modelo): corrente do log íntegra, 53 agentes, só modelos grátis, cotas respeitadas.

Limite honesto: o aprendizado é memória e notas por agente, **não** treino de pesos e **não** substitui a qualificação de 600 questões (31.800 avaliações), que ainda precisa de conjuntos de teste e avaliadores independentes (pendente). A Biblioteca Império do app guarda só metadados; o material de estudo vem de arquivos que o dono colocar em `material/`.

## Cada agente pensa com o seu modelo
`cadeiaDoAgente(id)`: modelo principal fixo por agente (espalhado entre os modelos grátis; pesados começam nos maiores) e reservas. O log registra o modelo **pedido** e o **real** devolvido pelo provedor, e cada troca (fallback) com o motivo. Sem chave ou sem resposta o passo falha e é registrado; nunca há texto inventado.

## Log auditável por agente
`logs/AAAA-MM-DD.ndjson` (global), `logs/agentes/<id>.ndjson` (por agente). Cada entrada: quem decidiu e por quê, modelo, hashes da entrada e da saída, tokens, tempo, resultado. As entradas formam uma **corrente de hashes**: editar, apagar ou reordenar quebra `npm run ciclo:verificar` (o fluxo roda a verificação a cada tick). O texto integral (pedido, resposta, justificativa), as tarefas e a memória são gravados **selados** (XChaCha20-Poly1305, chave `MAXIMUS_CICLO_CHAVE`) porque o repositório é público; sem a chave o armazém recusa gravar, a não ser com `MAXIMUS_CICLO_ABERTO=1`. Ver: `npm run ciclo -- log <agente>`. O contexto das rotinas vem da variável `CICLO_CONTEXTO` (não vai para o repositório) ou de `contexto.md`. `material/` e `contexto.md` são lidos em texto; se for sigilosos, sele com `npm run ciclo -- selar <arquivo>`.

## Segurança contra laço e abuso
Passos por execução (6), por tarefa (8), delegação com profundidade máxima 2 e até 3 filhos por tarefa, três saídas idênticas seguidas suspendem o agente, revisões limitadas a 2, idempotência por passo (`tarefa:etapa:passo`), simultaneidade 1 (`concurrency`). Texto de documentos e de outros agentes é tratado como dado no prompt. Tarefas críticas (marcadas pelo dono ou pelo próprio agente) passam por revisão independente: Honor (ou Sentinela, quando o autor é Honor), com **modelo diferente do autor** quando houver outro disponível; sem outro, o log registra "independência parcial". Revisão ilegível conta como não aprovada.

## Pausar e cancelar (só o dono)
Actions → "Ciclo dos agentes" → Run workflow: `pausar`, `retomar` ou `cancelar-tudo` (grava `controle.json` na branch de dados e cancela execuções em andamento), ou a variável `CICLO_PAUSADO=1`. O controle é relido da origem **antes de cada passo**. Tarefas avulsas: `controle.json` com `"cancelar": ["id"]`. Cada pausa/cancelamento fica no log.

## Como criar tarefas
Com a branch de dados baixada em `dados/` e a chave no ambiente: `CICLO_DIR=dados npm run ciclo -- tarefa <agente> "<pedido>" [--critica]`, depois commit e push da branch `ciclo-dados`. Agentes nomeados recebem uma rotina diária só se existir contexto real.

## Pendências conhecidas
- Interface no app para ver o log e pausar (hoje: GitHub e CLI).
- Criar tarefas pela interface do app (hoje: CLI).
- Qualificação por agente (31.800 avaliações) e Biblioteca como fonte de estudo.
- Validação real do fluxo no GitHub Actions só é possível depois do merge na branch padrão e da configuração dos segredos; os testes locais usam inferência simulada **apenas nos testes**, e o CLI foi executado sem chaves para provar que bloqueia em vez de inventar.

## Rotinas do dono com o app fechado

As rotinas criadas em Cérebro → Rotinas rodam no navegador. Para rodarem com o app fechado, o fluxo `Ciclo dos agentes` tem um passo extra (`npm run rotinas -- tick`), com o mesmo código do app (`src/lib/proativo/servidor.ts`):

1. Gere a chave e ligue o ciclo como descrito acima (`CICLO_ATIVO=1`, `MAXIMUS_CICLO_CHAVE`, ao menos uma chave grátis de IA; as rotinas "atrasadas" e "digest" não precisam de IA).
2. No painel de rotinas: **Copiar pacote para o servidor** e cole em um segredo do repositório chamado `MAXIMUS_ROTINAS` (limite do GitHub: 48 KB). Repita quando mudar rotinas ou agenda; o andamento das rotinas iguais é preservado.
3. A cada 20 min (horário de Brasília) o servidor executa o que venceu, grava o estado **selado** em `ciclo-dados/rotinas-estado.json` e imprime no log só contagens (o repositório é público; nada de conteúdo).
4. Para ver o resultado no app: na sua máquina, com a branch baixada e a chave, `CICLO_DIR=dados npm run rotinas -- ler`, e cole em **Importar do servidor**.

Limites: sem login do Google no servidor (Calendar/Gmail só no briefing do app); o GitHub pode atrasar o agendamento em minutos; rotinas de agente precisam de chave grátis de IA.
