# MAXIMUS — Especificação mestre e auditoria do Estatuto 2.0

Auditoria feita em 12/12/2026 sobre `main` + PR #22 (rascunho, base desta branch). Método: leitura do código, busca por símbolos, `tsc --noEmit` (limpo) e `vitest run` (83 arquivos, **953 testes passando**). Nada foi medido em produção nesta auditoria; "comprovado" aqui significa **teste automatizado local + código ligado ao app**, e nunca equivale a validação publicada (§65).

Legenda: **C** implementado e comprovado (local) · **P** parcial · **N** não implementado · **B** bloqueado · **I** incompatível com a infraestrutura atual · **A** depende de autorização do dono.
Por requisito: prioridade da §66 (Cr crítica, Al altíssima, Hi alta, Ev evolução).

| § | Requisito | Status | Pri | Evidência no repositório / lacuna |
|---|---|---|---|---|
| 1 | Missão, "fazer o simples muito bem", sem declarar sem provar | P | Cr | Disciplina de relatório em `docs/homologacao-fase1.md`; sem portão automático de "concluído" ligado ao CI (ver QUALITY_GATES) |
| 2 | Personalidade consistente do Max | P | Al | `src/lib/max/persona.ts` (prompt, só para o Max), contestação de premissa no texto da persona; consistência não medida |
| 3 | Identidade cristã/católica e base de conhecimento | P | Al | modo "fé" em `src/lib/modes.ts` (referências listadas, prompt); **não há base indexada** de Escritura/Catecismo/Vaticano |
| 4 | Biblioteca de comportamento humano (PNL crítica) | N | Al | nenhum material nem método; só mencionado em modos genéricos |
| 5 | Registro multimodelo e adaptadores por provedor | P | Cr | `src/lib/cerebroia.ts`, `catalogo*.ts`, `modelos.ts`, `trio1t.ts`; ver MODEL_REGISTRY (campos de licença/contexto/cota incompletos; trio de 1T identificado em `trio1t.ts`; "~145B" a identificar) |
| 6 | Orquestrador: filas persistentes, 4 regimes, revisão cruzada | P | Cr | Conselho/debate/juiz (`conselho.ts`), fila de ordens (`organizacao/`), ciclo (`ciclo/`); **faltam os 4 regimes nomeados, orçamento por regime e fila persistente no servidor** (fila vive no navegador) |
| 7 | Metodologia de raciocínio (12 passos) | P | Al | `cognicao/` (plano, camadas, falhas, bateria de 120 cenários) e `docs/COGNICAO.md`; não ligado como fluxo único visível |
| 8 | 53 agentes com contrato operacional | C | Cr | `agents.ts` (27) + `auxiliares.ts` (26); contrato em `organizacao/contrato.ts`; `tests/organizacao.test.ts`, `auxiliares.test.ts`. Memória individual e indicadores de desempenho reais: parciais |
| 9 | Autonomia, estados reais, Honor/Sentinela | P | Cr | máquina de estados em `organizacao/fila.ts` (planejando, executando, revisando, bloqueada, concluída…); faltam "aguardando recursos/autorização" como estados e agentes que **propõem trabalho sozinhos** fora do GitHub Actions |
| 10 | Central de comando com dados reais | P | Al | `Agente.tsx`, `escritorio/`, painel de ordens; sem tempo de execução, consumo e qualidade agregados |
| 11 | Design e identidade | P | Hi | `docs/REDESIGN.md`, capturas; axe só na home (0 violações) |
| 12 | Voz bidirecional, interrupção, STT/TTS livres | P | Al | Piper em `voz/neural.ts` (testado simulado), `JarvisVoz.tsx`; **não ouvido em aparelho**; STT livre e identificação de idioma ausentes |
| 13 | Internet e navegador real | P | Cr | `web/busca.ts`, `extrair.ts`, `leitor.ts` (leitor protegido); **sem navegador controlável** (Playwright/Browser Use não integrados) |
| 14 | Integrações (Gmail, Drive, Calendar, WhatsApp…) e centro de integrações | P | Al | `conexoes.ts`/`Conexoes.tsx`: Spotify e YouTube; resto N/A. Ver INTEGRATIONS_MATRIX |
| 15–25 | Imperium: equipe, pesquisa, canais, produção, direitos, cursos, e-books, marketing, analítica | P | Hi | `fabrica/` (canais, roteiro, curso, ebook, marketing, vendas, ideias), `producao/`, `EditorVideo`; **sem dados reais de plataformas**, sem FFmpeg/Remotion/Whisper, sem analítica; metas de publicação (§19): **pendente de confirmação do dono** |
| 26–29 | Educação universitária, sala imersiva, lousa, lab 3D | P | Hi | `aula*.ts`, `Aula.tsx`, `SalaDeAula.tsx`, `aula/linhaDoTempo.ts`, `Estudio*`; "Aluno 01…" como agentes **não existem**; PBR/KTX2/Rapier ausentes; TripoSR só no nó Kaggle (não executado) |
| 30–32 | Biblioteca Império, pesquisa contínua, jornal | P/N | Al | `library.ts`, `neural/memoria.ts` (busca híbrida no navegador), `noticias.ts`; sem OCR/DOCX/ZIP, sem proveniência/versões; **jornal** em duas edições: N (há `noticias.ts` simples) |
| 33–36 | Assistente executivo, metas 2027, despertador, conselho estratégico | P/N | Hi | `agenda.ts`, `Hoje.tsx`; metas de 2027 e despertador matemático: N; conselho estratégico: N |
| 37–39 | Reflexões (diário, interlocutor, privacidade) | N | Hi | não existe; `cofre.ts` (XChaCha20-Poly1305) é a base de cifra reutilizável |
| 40–42 | Mundo das Ideias, co-work, simulações | P | Ev | `fabrica/ideias.ts`; salas privadas e importação de outras IAs: N; simulações: N |
| 43–44 | Vibe Coder e autoaperfeiçoamento controlado | P | Hi | `agente/` (análise de código, grafo), `ciclo/`; criar branches/PRs pelo Max: N; ciclo de melhoria com reversão: N |
| 45–46 | Geração de imagem/vídeo | P/B | Hi | `/api/imagem`, `/api/video` dependem de provedor configurado; ComfyUI/FLUX: B (sem GPU gratuita contínua) |
| 47–50 | Consciência situacional, antecipação, ambiente, Comandante | N | Ev | só `Hoje.tsx`; Modo Comandante: N (há delegação em `organizacao/execucao.ts`) |
| 51–55 | Memória de decisões, Contestador, Radar, Aprendiz, Autodiagnóstico | P/N | Ev | diário do agente (`agente/diario.ts`) cobre decisões por agente; Contestador, Radar, Aprendiz: N; autodiagnóstico: N |
| 56 | Modo offline | P | Ev | LLM no navegador (`llmlocal*.ts`, WebLLM), memória local; sem PWA offline verificado |
| 57 | Continuidade, checkpoints, idempotência | C | Cr | `ciclo/continuidade.ts`, `cognicao/checkpoint.ts`, idempotência por passo em `ciclo/orquestrador.ts`; testes em `tests/ciclo.test.ts` |
| 58 | Memória inteligente por categoria | P | Cr | `neural/memoria.ts`, diário, memória do ciclo; sem categorias formais nem expiração/correção |
| 59 | Custo zero, inventário e limites rígidos | P | Cr | cotas por provedor em `ciclo/tipos.ts` (só no ciclo); **o caminho interativo (chat, conselho) não tem teto de orçamento no servidor** |
| 60 | Criptografia: AES-256-GCM, TLS 1.3, ML-KEM, chaves por classe | P | Cr | `cofre.ts` usa XChaCha20-Poly1305 (@noble, revisado) e `ciclo/log.ts` corrente de hashes; HSTS em `next.config.ts`; ML-KEM e rotação de chaves: N |
| 61 | Zero Trust: autenticação privada, MFA, sessões, auditoria | **N (crítico)** | Cr | **nenhuma autenticação no servidor**: `proxy.ts` só aplica CSP; as rotas usam origem + limite de taxa (`apiguard.ts`). Ver SECURITY_THREAT_MODEL |
| 62 | Defesa (injeção, XSS, CSRF, SSRF…), botão de emergência | P | Cr | CSP com nonce e Trusted Types, `security.ts`, `scripts/security-probe.mjs`, DNS/SSRF em `web/rede.ts`; dados da web como dado; **botão de emergência: N** |
| 63 | Avaliação de repositórios e skills | P | Al | `docs/AVALIACAO-REFERENCIAS.md`, `AVALIACAO-BIBLIOTECAS.md`, `SKILLS-E-PLUGINS.md`, `paridade/catalogo.ts`; "clonado ≠ integrado" respeitado |
| 64 | Testes, seis suítes originais, 31.800 avaliações | P/B | Cr | 953 testes; bateria de 120 cenários; **seis suítes originais não localizadas** (não inventadas); 31.800: B (precisa de modelos/chaves e avaliadores independentes) |
| 65 | Critérios de homologação (validação publicada) | P | Cr | nenhum item foi validado no ambiente publicado nesta auditoria |
| 66–68 | Ordem, auditoria primeiro, diretriz final | — | — | Esta auditoria cumpre a §67 (nove documentos); execução segue IMPLEMENTATION_BACKLOG |

## Dimensão em números (auditados)
- 53 componentes: 27 em `agents.ts` (Max + 26) + 26 auxiliares, todos com contrato.
- Testes: 953 verdes; `tsc` limpo; build de produção verificado em PRs anteriores (`docs/homologacao-fase1.md`).
- Itens C comprovados de ponta a ponta no publicado: **0** (nenhum foi validado em produção nesta sessão).

## Decisões de método adotadas (do coordenador, aprovadas pelo dono)
Custo R$ 0,00; escolher sozinho opções gratuitas e licenciadas; queda segura sem simular respostas; chaves de modelo só na Vercel (`NVIDIA_API_KEY`), nunca pedidas em chat; sem movimentar dinheiro, publicar ou enviar mensagens externas sem autorização; "Scooter" não identificado, TripoSR adotado; metas de publicação registradas como **pendentes de confirmação do dono** (§19).
