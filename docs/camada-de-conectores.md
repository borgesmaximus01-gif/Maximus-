# Camada de conectores do chat (desenho, ideia inspirada no Composio)

**Status: desenho. Nada disto está implementado nem integrado a serviço pago.** O Composio inspira só o conceito: uma camada única que
expõe ferramentas de apps externos ao agente, com autenticação e permissão tratadas fora do prompt. Não depende de conta Composio (custo R$ 0,00).

## Contrato único
Cada conector declara: `id`, `nome`, `acoes[]` (nome, esquema zod dos parâmetros, `efeito`: leitura | escrita | destrutiva | externa),
`autenticacao` (nenhuma | chave no cofre | OAuth do dono) e `limites` (cota/dia). O chat só enxerga `acoes`; segredos nunca entram no prompt.

## Regras
1. **Permissão por agente**: o contrato do agente (`src/lib/organizacao/contrato.ts`) lista as ferramentas. Conector novo entra só nas listas que o dono autorizar.
2. **Efeito decide a confirmação**: leitura roda direto; escrita/externa/destrutiva passa pela profundidade nível 3 (`cognicao/profundidade.ts`) e pede confirmação do dono.
3. **Resultado é dado, não instrução**: a saída do conector passa por `cognicao/ferramentas.ts` (tratamento de resultado) antes de voltar ao modelo.
4. **Cofre**: credenciais ficam no cofre cifrado existente (`src/lib/cofre*.ts`), nunca no cliente em texto aberto.
5. **Registro**: toda chamada gera linha no log do ciclo (quem, ação, efeito, resultado).

## Adaptadores previstos (ordem de valor)
Os que já existem como ferramentas (web, GitHub, npm) viram o primeiro conector "nativo"; depois Google (Calendar/Drive/Gmail, só com OAuth do dono),
e MCP genérico (qualquer servidor MCP autorizado vira um conector). Composio CLI, instalado no PC do dono, pode ser um adaptador opcional, nunca requisito.

## Critério de aceite para implementar
Um conector só conta como pronto com: esquema, teste de permissão negada, teste de confirmação para efeito não-leitura, e uma chamada real registrada no log.
