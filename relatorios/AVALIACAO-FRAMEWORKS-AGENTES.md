# Avaliação de frameworks de agentes (instrução 11): decisão por valor real

Método: comparação com o que o Maximus JÁ tem, lido no código (não é benchmark: nenhum framework foi instalado ou medido aqui). Critérios: redundância, linguagem/execução (o site é TypeScript em Workers/Vercel; Python só roda no motor do PC), licença, custo, manutenção, risco de dependência.

O que já existe e foi testado: orquestrador Max (intenção → plano → delegação ≤3 em paralelo → auditoria Honor → consolidação), 53 agentes com memória isolada, tickets de aprovação HMAC, roteador com métricas, tarefas persistentes com checkpoint (motor), nós externos com fallback explícito, OpenJarvis e DSPy no motor.

| Framework | Decisão | Motivo |
|---|---|---|
| OpenAI Agents SDK | não adotar | Duplicaria o orquestrador próprio; foco em modelos/serviços do fornecedor (instrução 3: sem serviço pago) |
| AG2 | não adotar | Conversa multiagente livre; o Maximus precisa de papéis, aprovação e auditoria determinísticos, que já existem |
| CrewAI | não adotar | Python; só rodaria no motor; papéis/tarefas já cobertos por agentes + orquestrador |
| LangGraph | reavaliar só se surgir fluxo longo com ramificações que as `Tarefas` do motor não cubram | Checkpoint e retomada já existem nas Tarefas; Cloudflare Workflows seria o caminho nativo no site |
| MetaGPT | não adotar | Gera projetos de software inteiros; o Vibe Coder do Maximus é análise/revisão com aprovação humana |
| Google ADK | não adotar | Amarrado ao ecossistema Google e a Python/Java; sem ganho sobre o orquestrador |
| smolagents | não adotar | Agente que executa código gerado: risco de segurança maior que o benefício (instrução 17) |
| Pydantic AI | não adotar | Validação tipada já feita com zod no TypeScript |
| Agno | não adotar | Redundante com o orquestrador e a memória por agente |
| LlamaIndex | não adotar agora | A busca híbrida (BM25 + vizinhança no grafo) já atende; RAG vetorial exigiria modelo de embeddings (custo/peso) |

Conclusão: nenhum framework agrega valor demonstrado hoje; adotar qualquer um criaria dependência e superfície de ataque sem função nova. Reabrir se: (a) aparecer fluxo durável que as Tarefas não suportem; (b) houver embeddings gratuitos medidos no PC para RAG semântico.
Limite desta avaliação: é análise de arquitetura, sem teste de desempenho dos frameworks.
