# Diretriz "Evolução avançada de engenharia" (13 seções) — inventário e plano

Recebida em 13/12/2026. Regras mantidas: custo R$ 0, nada simulado, só mecanismos oficiais, preservar o que funciona, bloqueado = documentado. Status: P pendente, B bloqueado (depende de credencial/hardware/decisão), ◐ parcial existente.

| § | Tema | Já existe | Falta | Item do backlog | Status |
|---|------|-----------|-------|-----------------|--------|
| 1 | Multimodelo (Nemotron 550B, trio ~1T, Kimi, ~145B, GPT-OSS 120B/20B) | Conselho do ambiente, `trio1t.ts`, roteamento (#22), orçamento (#24) | Registro tipado com IDs exatos, regimes, paralelismo, revisão cruzada, síntese, fila persistente; ~145B segue sem identificação (B) | B-03, B-04, B-05 | ◐ |
| 2 | 52 agentes profissionais | 53 agentes, contratos, fila de ordens, revisão (Honor), central de comando real (#26) | Memória individual persistente, iniciativa, autoridade delimitada, eventos de ferramentas, Sentinela fiscalizando | B-10, B-16, B-17 | ◐ |
| 3 | OpenClaw e integrações (Gmail, Drive, Calendar, WhatsApp, Instagram, YouTube, TikTok, GitHub, Cloudflare, Vercel, Chrome) | Cliente MCP e hooks (#22), Calendar parcial | OAuth por escopo, sessões isoladas, navegador (Playwright), WhatsApp/Instagram só por API oficial e com restrições do dono; sem banco/financeiro | B-08, B-13, B-14 | P |
| 4 | Personalidade e base católica | Cognição, Contestador parcial | Persona persistente, base de fontes (PubMed, APA, SEP, Cochrane, Vaticano) com citação verificável | B-28, B-29 | P |
| 5 | Design e chat | Tema obsidiana/dourado, streaming | Edição de mensagens, interrupção, artefatos, histórico organizado, revisão mobile | B-30 | P |
| 6 | Voz | Voz por navegador | STT real (Whisper/faster-whisper exige servidor com recursos; hoje B), VAD, TTS pt-BR; LiveKit/Pipecat exigem infraestrutura: avaliar | B-11 | B parcial |
| 7 | 3D cinematográfico | R3F, laboratório 2D/3D | Esteira imagem→GLB (TRELLIS/Hunyuan/TripoSR exigem GPU: B; alternativa procedural e ativos licenciados Poly Haven/ambientCG), HDRI, LOD | B-27 | B parcial |
| 8 | Educação imersiva | Aulas, sala 3D | Sala 1ª pessoa, lousa sincronizada, alunos virtuais, interrupção contextual, KaTeX | B-26 | P |
| 9 | Imperium (canais, vídeo, vendas) | Núcleo Imperium | Esteira de vídeo (FFmpeg/Remotion exigem worker; B), publicação só com autorização, painel só com dados reais de APIs oficiais | B-24, B-25 | B parcial |
| 10 | Biblioteca, RAG, jornal | Biblioteca, memória neural híbrida | Grafo, OCR, citações por página, jornal manhã/noite com fonte e data | B-19, B-23 | ◐ |
| 11 | Reflexões e rotina | Metas básicas | Diário privado, despertador com desafio, fotos protegidas, conselho estratégico | B-20, B-21 | P |
| 12 | Mundo das Ideias e Vibe Coder | Extensões, análise parcial | Grafo de dependências, execução isolada, auto-melhoria com autorização | B-14, B-31 | P |
| 13 | Funcionalidades obrigatórias (Comandante, Contestador, Aprendiz, Radar, Memória de Decisões, Consciência Situacional, Antecipatória, Conselho Pessoal, Controle Ambiental, Simulações, Autodiagnóstico, Autoaperfeiçoamento, Offline, Continuidade) | Parte (Contestador, ciclo autônomo) | Inventariar uma a uma e entregar com teste | B-16, B-32..B-39 | P |

## Princípios aplicados
- Parâmetros não medem raciocínio: cada combinação de modelos só entra em regime com medição registrada (latência, acerto em conjunto próprio).
- Repositórios citados são referência; só entra dependência após checar licença, manutenção e custo. Nada de GPU, WhatsApp/Instagram pessoal não oficial, bancos ou conversas trancadas.
- Ordem mantida: P0 (segurança, inferência real) → P1 → demais. Próximo: B-03.
