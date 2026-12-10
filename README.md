# Máximo

Assistente pessoal estilo Jarvis e treinador de vida. **Custo zero**: só biblioteca padrão do Python,
memória em SQLite local e, opcionalmente, um modelo local gratuito via [Ollama](https://ollama.com).
Nenhuma API paga, nuvem ou deploy.

## Uso
    python -m maximo --modo fitness

Modos: geral, fitness, estudos, financas, carreira, mente, planejador (`/modos`).
Com Ollama rodando, o Máximo gera rascunho, se autocritica e entrega a resposta final.
Sem Ollama, conduz um roteiro de perguntas e monta um plano (modo offline).

## Testes
    python -m unittest discover tests
