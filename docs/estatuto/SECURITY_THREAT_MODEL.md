# Modelo de ameaças (§60–§62)

Ativos: chaves de modelo na Vercel (`NVIDIA_API_KEY` etc.), cotas gratuitas, conversas, reflexões e fotos futuras, cofre cifrado (Vercel Blob), ponte do PC, repositório.
Adversários: visitante anônimo da internet, página/documento com injeção de prompt, dependência comprometida, extensão/plugin malicioso, rede hostil.

## Achados da auditoria
| ID | Severidade | Achado | Evidência | Correção |
|---|---|---|---|---|
| S-01 | **Crítica** | **Sem autenticação no servidor.** Qualquer cliente pode chamar `/api/chat`, `/api/agente`, `/api/estudio`, etc. e gastar as cotas/chaves do dono. A checagem de origem (`isSameOrigin`) é facilmente forjável fora do navegador (basta enviar `Origin` e `Host` iguais); o limite de taxa só reduz o abuso | `src/proxy.ts` (só CSP), `src/lib/security.ts#isSameOrigin`, `apiguard.ts` | **Em PR:** portão do dono no `proxy.ts` (cookie HMAC, Web Crypto, comparação em tempo constante, limite de tentativas); ativação por segredo da Vercel; alternativa sem código: *Vercel Authentication* na produção. Backlog B-01 |
| S-02 | Alta | Sem MFA, sem sessões revogáveis, sem trilha de auditoria de acesso | — | B-01 (segundo fator por TOTP no portão) |
| S-03 | Alta | Sem teto de orçamento no caminho interativo (só o ciclo tem cotas) | `ciclo/tipos.ts` vs rotas | B-02 |
| S-04 | Média | Sem botão de emergência (parar agentes, revogar sessões, suspender integrações) | — | B-09 |
| S-05 | Média | Criptografia: cofre usa XChaCha20-Poly1305 (@noble, revisado), não AES-256-GCM; ML-KEM ausente; rotação de chaves inexistente | `cofre.ts` | XChaCha20-Poly1305 é AEAD moderno e adequado; decisão: **manter** e documentar (agilidade criptográfica por versão de formato); ML-KEM só quando houver caso de uso (troca de chave entre dispositivos), com biblioteca revisada (@noble/post-quantum). B-15 |
| S-06 | Média | Plugins: só porta de entrada; nenhum código externo é carregado (correto) | `extensoes/plugins.ts` | manter assim até haver isolamento verificado |
| S-07 | Baixa | `strict-dynamic` + Trusted Types podem barrar o ONNX Runtime da voz neural; queda para voz do aparelho | `docs/homologacao-fase1.md` | validar em navegador real |
| S-08 | Informativa | `/ADM` público: não encontrado no repositório | busca por "ADM" | revalidar na produção (não verificado) |

## Controles existentes (comprovados por teste local)
CSP com nonce, Trusted Types, HSTS, cabeçalhos em `next.config.ts`; limites de corpo e taxa; SSRF/DNS em `web/rede.ts` e `/api/mcp` (somente https público); sanitização e schemas Zod (`security.ts`); cofre com prova de trabalho e verificação em tempo constante; log do ciclo em corrente de hashes + selagem; sonda `scripts/security-probe.mjs` no CI (com e sem proxy confiável); `npm audit` no CI; dados da web e de documentos tratados como dados.

## Regras de projeto
Sem criptografia própria; sem segredo no código/logs/commits; dados pessoais (Reflexões) **não** vão a modelos externos sem opt-in explícito por sessão; robots.txt não é segurança; agentes não alteram as próprias permissões.

## Ativar o portão (B-01)
Na Vercel (Settings → Environment Variables), crie `MAXIMUS_ACESSO` com uma senha de **16 ou mais caracteres** (sem ela, o portão fica desligado e o app abre como antes; com senha curta, tudo fica fechado de propósito). Publique. Para revogar todas as sessões na hora (botão de emergência): troque a senha ou defina `MAXIMUS_ACESSO_EPOCA` com outro valor. Limites conhecidos: tentativas limitadas por instância serverless (a senha longa é a barreira principal); sem MFA ainda (S-02); requisições de pré-busca do Next ficam fora do proxy e só devolvem o invólucro estático do app, cujo código já é público.
