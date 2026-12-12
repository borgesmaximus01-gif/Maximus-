# Portões de qualidade (§64, §65)

## Portão de CI (já existe, `.github/workflows/ci.yml`)
`npm run typecheck` · `npm test` (953) · `npm run security:audit` · `npm run build` · sonda de segurança (com e sem proxy confiável) · testes Python (`unittest`).

## Critérios para marcar "Concluído" (§65)
Todos obrigatórios; faltou um → **Parcial**; depende de recurso externo → **Bloqueado**:
implementação real · interface funcional · backend integrado · persistência (se couber) · teste automatizado · teste ponta a ponta · tratamento de erro · segurança compatível · evidência (log/captura reais) · documentação · desempenho aceitável · **validação no ambiente publicado**.

## Níveis de evidência usados nos relatórios
L1 unitário/integração local · L2 navegador (Playwright em Chromium headless, sem GPU) · L3 build de produção local · L4 preview da Vercel · L5 produção. Hoje a maioria está em L1–L3; **nenhum item está em L5 validado por esta thread**.

## Suítes
- As **seis suítes originais de homologação não foram localizadas** no repositório (nenhum arquivo com esse nome/critério). Não serão inventadas; pendência: o dono indicar onde estão.
- Presentes: 83 arquivos Vitest (953), 3 de Python (`tests/test_*.py`), bateria de 120 cenários de cognição (`cognicao/avaliacao`), `npm run avaliar*` (precisam de chave, **não executadas**).
- Lacunas a cobrir (B-17): navegador de ponta a ponta nas telas além da home, acessibilidade por tela, voz, educação, 3D, mídia, desempenho em aparelho real.

## Qualificação 31.800 (53 × 600, três rodadas de 200, 199/200 e zero críticas)
Estado: **Bloqueada**. Falta (1) conjunto de questões por agente com separação treino/avaliação/regressão e gabarito protegido, (2) modelos avaliadores independentes e chaves, (3) cota gratuita suficiente (~31.800 chamadas + julgamentos). Plano: gerar e versionar conjuntos por agente em arquivos selados (sem o gabarito no cliente), executar pelo ciclo (Actions) respeitando cotas, registrar versão/modelo/conjunto/evidência. Resultado só é publicado como "medido" depois de rodar. B-18.
