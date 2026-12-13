# Backlog de implementação (ordem da §66; cada item = PR de rascunho pequeno e verificável)

Estado: ☐ pendente · ◐ em andamento · ☑ pronto (com evidência no PR). Um item só vira ☑ com teste e evidência (QUALITY_GATES).

## Crítica
| ID | Item | Critério de aceite |
|---|---|---|
| B-01 | Portão de acesso do dono no servidor (S-01/S-02): cookie assinado HMAC, tentativas limitadas, segredo na Vercel, falha segura | acesso anônimo a `/` e a toda `/api/*` recusado quando ativado; testes de sessão válida/expirada/forjada; sonda de segurança no CI |
| B-02 | Orçamento central no servidor (S-03): teto diário/minuto por provedor e regime, contadores reais, recusa clara | rota recusa ao estourar; teste; painel lê contadores reais |
| B-03 | Regimes Rápido/Inteligente/Conselho/Full Power como política única (§6) | cada regime com limite de modelos e custo; "Full Power" nunca chama todos |
| B-04 | Registro de modelos tipado (licença, parâmetros, contexto, cota, política de dados) e "testar de verdade" | `MODEL_REGISTRY` gerado do código; teste de esquema |
| B-05 | Fila de trabalho persistente fora do navegador (Vercel Blob/arquivo no ciclo) | ordens sobrevivem à troca de aparelho; idempotência |
| B-06 | Estados "aguardando recursos/autorização" na máquina de estados | transições válidas testadas |
| B-07 | Central de comando com eventos reais (duração, consumo, modelos, fontes) | indicadores derivam de eventos gravados; sem dado fictício |
| B-09 | Botão de emergência (parar agentes, revogar sessões, suspender integrações, pausar ciclo) | testes + efeito verificável |
| B-10 | Memória por categorias, expiração e correção; busca/edição/exclusão pelo dono | testes de isolamento |
| B-12 | Inventário de capacidade real (CPU/RAM/disco/cotas/latência por provedor) medido, sem somar nós | arquivo gerado por script, com data |
| B-15 | Agilidade criptográfica (versão de formato) e chaves por classe de dado; ML-KEM só com caso de uso | ver S-05 |

## Altíssima
| ID | Item |
|---|---|
| B-08 | Centro de integrações com permissões, última atividade e revogação |
| B-11 | Chat e voz: STT livre (Whisper no navegador/Kaggle), detecção de idioma, interrupção |
| B-13 | Calendar somente-leitura por OAuth PKCE (depende do dono criar o app do Google) |
| B-14 | Navegador operacional: Playwright como ferramenta do Max em sandbox (Actions), com lista de domínios, sem contornar CAPTCHA |
| B-16 | Persona/Contestador (§52): crítica estruturada de premissas e planos, testada contra casos |
| B-17 | Testes: ponta a ponta nas telas, acessibilidade por tela, desempenho em aparelho real |
| B-18 | Qualificação 31.800 (ver QUALITY_GATES): conjuntos, avaliadores, execução pelo ciclo |
| B-19 | Biblioteca: OCR, DOCX, ZIP, proveniência/versões, deduplicação, citações com página |

## Alta
B-20 Reflexões privadas (cifradas no cofre; sem envio a modelo externo por padrão) · B-21 Metas 2027 e despertador (Web Push com limitações documentadas) · B-22 Importar conversas de ChatGPT/Claude/Gemini por arquivo · B-23 Jornal Global (duas edições, fontes, fato×hipótese) · B-24 Imperium analítico com dados reais (importação manual de CSV de plataformas) · B-25 Esteira de vídeo (FFmpeg.wasm/Actions, Whisper para legendas) · B-26 Aula: alunos-agentes 01..N e lousa · B-27 Laboratório 3D: glTF, KTX2, PBR, LOD · B-28 Base católica indexada (Escritura, Catecismo, documentos oficiais; só fontes livres) · B-29 Biblioteca de comportamento humano com nota de evidência (PNL com ressalva)

## Evolução
B-30 Mundo das Ideias/salas · B-31 Simulações com premissas · B-32 Modo Comandante · B-33 Conselho estratégico pessoal · B-34 Autodiagnóstico · B-35 Autoaperfeiçoamento controlado (fluxo da §44, sempre em PR) · B-36 Offline (PWA) · B-37 Home Assistant · B-38 Radar de oportunidades · B-39 Modo Aprendiz.

## Pendências do dono (não bloqueiam o resto)
Metas de publicação da §19 (por canal ou total) · onde estão as seis suítes originais · qual era o modelo de ~145B e os dois repositórios 3D · escolha entre *Vercel Authentication* e portão próprio (B-01; recomendo o portão próprio por ser gratuito, e independente de plano).

## Progresso desta thread
- ☑ Auditoria e nove documentos (este PR).
- ◐ B-01 portão de acesso: implementado e testado localmente (12 testes, servidor real com curl, passo no CI); **fica desligado até o dono definir `MAXIMUS_ACESSO` na Vercel** e depende de publicar (L5 não validado).
- ◐ B-02 orçamento do servidor: `src/lib/orcamento.ts` conta cada chamada real com chave do servidor, por provedor/dia/minuto, recusa com 429 (o conselho passa a outra voz); `/api/orcamento` mostra os contadores; o gateway PAGO fica em 0 por padrão. Limite: contadores por instância (durável: B-05). 8 testes novos.
- ◐ B-06 estados "aguardando recursos" e "aguardando autorização" (+ rótulo "reprovada"): `espera` na ordem, `aguardar`/`retomar`/`rotuloDaOrdem` em `organizacao/fila.ts`; 429 do provedor coloca a ordem em espera por recursos. Autorização do dono ainda não tem tela que a conceda.
- ◐ B-09 botão de emergência: trava agentes (`executarOrdem` e `cumprirOrdem`), apaga conexões e encerra a sessão **deste navegador**; verificado em Chromium (390 e 1440 px). Revogar todos os aparelhos = trocar `MAXIMUS_ACESSO`/`MAXIMUS_ACESSO_EPOCA`; pausar o ciclo = `CICLO_PAUSADO=1`.
- ◐ B-07 central de comando: `organizacao/comando.ts` agrega só ordens gravadas (fases, fontes ia/local, esperas, mediana de duração, aprovação) e `CentralComando` mostra isso com os contadores reais de `/api/orcamento`; sem dados mostra "sem dados". Não mede consumo de CPU/RAM (não há coleta real ainda: B-12). 3 testes novos.
- ◐ B-03 regimes: `src/lib/regime.ts` (Rápido = só o juiz; Inteligente = padrão; Conselho = reúne sempre; Full Power = todas as vozes + debate/revisão cruzada + síntese do juiz). Cabeçalho `x-maximus-regime` aplicado em `/api/chat` sobre o conselho do usuário e o do servidor; seletor em Conexões → Conselho. Execução paralela, reservas (recuperação de falhas), cotas e síntese já existiam no conselho. Falta medir combinações de modelos (B-04) e fila persistente (B-05). 5 testes.
- ◐ B-04 registro tipado: `src/lib/registroModelos.ts` (Nemotron 3 Ultra 550B, Kimi K2, Ling 1T, DeepSeek V4 Pro, Kimi K3, GPT-OSS 120B/20B, Nemotron Super) com ids exatos por provedor, tamanho, licença, fonte e `medido: null` até haver avaliação real; `/api/registro` diz o que o servidor consegue chamar (só olha se a chave existe). O modelo de ~145B segue não identificado. 6 testes.
- ◐ B-05 fila persistente: `filaServidor.ts` (idempotência por chave, lease, tentativas com espera crescente, teto de 200, versão otimista) + `filaBlob.ts` (Vercel Blob privado) + `/api/fila` (só com o portão ligado e Blob configurado). 10 testes com armazém em memória. **Não testado contra o Blob real** e sem transação: serve a um dono só, não a alta concorrência. As ordens da interface ainda vivem no aparelho; ligá-las a esta fila é o passo seguinte.
- ◐ B-10 memória estruturada: `memoriaMax.ts` (categorias episódica/semântica/pessoal/operacional/agente, fato × hipótese, origem, expiração, busca, edição, exclusão, teto de 300) + painel em Cérebro → Memória; o Shell envia ao chat até 3 itens que combinam com a pergunta (nunca os pessoais; memória de agente só ao próprio agente). Verificado em Chromium: guardar, persistir ao recarregar e esquecer. 8 testes. Fica só no aparelho (sem sincronização) e a busca é lexical.
- ✓ (local, verificado em Chromium) Aba **Núcleo** (`src/components/Nucleo.tsx`, `src/lib/nucleo/*`): Memória de Decisões (revisão por data), Reflexões (diário privado, meta semanal com sequência), Contestador (chama os modelos de verdade; sem IA diz que não pode), Autodiagnóstico (sinais medidos: rede, armazenamento, WebGL, offline, orçamento e modelos do servidor) e Protocolo de Continuidade (backup com hash, sem chaves/tokens; ponto de retomada). 16 testes. Cobre parte de B-16, B-20 e B-21; faltam despertador com desafio, fotos, leitura semanal e Conselho Estratégico.
- ◐ B-12 capacidade real: Núcleo → Capacidade mede CPU/RAM/disco/latência do servidor (`/api/capacidade`, limite de cgroup quando legível) e do aparelho; não soma RAM de nós distintos, não declara meta atingida (64 GiB / 240 GB: não atingida, nenhum disco persistente medido) e lista VRAM e outros provedores como "não medido". 4 testes. Falta: histórico de cotas por provedor quando houver outros provedores conectados.
- ◐ B-19 Biblioteca: importa DOCX, EPUB (ordem da spine, capítulos citáveis), ZIP (defesas contra bomba/traversal/cifrado) e imagens; OCR local Tesseract (por+eng, Apache-2.0, servido de /vendor/ocr com CSP própria) para imagem e PDF escaneado (até 30 páginas); busca cita "p. N" ou "cap. N — título". 8 testes + verificação em Chromium (EPUB em ZIP, PNG e PDF escaneado, OCR 94–95%). Falta: MarkItDown/docling (exigem servidor Python), OCR em lote maior, índice semântico.
- ◐ B-19 OCR medido: modelo best de português, ampliação, duas versões (cinza e mediana+Otsu) e filtro por confiança de palavra. Impressão limpa 99,6%, PDF escaneado 98%, imagem muito degradada 78–100% (scripts/ocr-bench/LEIAME.md).
- ◐ B-04/§1 Full Power: trio de ~1T (Kimi K2, Ling 2.6 1T, DeepSeek V4 Pro) ligado por padrão no conselho do servidor; no regime Full Power entram também todos os Nemotron com chave (Ultra 550B e Super 120B), com debate. Só entra quem tem chave.
- ◐ B-08 Google só leitura: Gmail (25 últimos), Agenda (30 dias) e Drive (25 arquivos + texto de 5 Google Docs) viram documentos em Meus documentos. Token só no navegador. Depende do dono criar o Client ID e ativar as APIs.
- Próximo: B-20/B-21 (despertador, metas, Conselho Estratégico Pessoal) e B-23 (jornal).
