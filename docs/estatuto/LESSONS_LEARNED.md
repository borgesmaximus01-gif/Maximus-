# Lições aprendidas (registro vivo)

| Data | Lição | Origem | Consequência |
|---|---|---|---|
| 12/12/2026 | "Rodar" não é "protegido": o app inteiro era público; a checagem de origem não é autenticação | auditoria S-01 | portão de acesso antes de novas telas (B-01) |
| 12/12/2026 | A branch padrão do GitHub não é `main` e a branch de produção da Vercel também não: PR mesclado ≠ publicado | contexto do coordenador | todo relatório diferencia local/homologação/produção |
| 12/12/2026 | Documentos de fase anteriores já classificam o que é "simulado" × "verificado"; manter esse hábito | `docs/homologacao-fase1.md` | tabelas com coluna "Não verificado" |
| 12/12/2026 | Números de parâmetros semelhantes não identificam modelos; o estatuto proíbe substituição | §5 | MODEL_REGISTRY lista pendências em vez de preencher |
| 12/12/2026 | A rede do ambiente de desenvolvimento não alcança Hugging Face, Poly Haven nem Kaggle: voz, texturas e TripoSR só foram testados com carregamento simulado | homologação fase 4 | validar em aparelho real antes de chamar de "concluído" |
| 12/12/2026 | O ciclo autônomo é "disponibilidade", não 53 agentes pensando sem parar: o limite real são as cotas grátis | `docs/CICLO.md` | orçamento no caminho interativo (B-02) |
