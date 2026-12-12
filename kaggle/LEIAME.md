# Nó Kaggle do Max

Usa a GPU e a RAM grátis de um notebook do Kaggle para servir um modelo aberto, que entra no Conselho de IAs do Max como mais uma voz (provedor `kaggle`).

**Status honesto:** o código, os testes (hardware, autenticação, limites, fallback, validação do endereço) e o notebook estão prontos. **Nada disso foi executado num Kaggle de verdade**: o ambiente onde isso foi escrito não alcança kaggle.com nem tem GPU. O primeiro teste real é seu (passos abaixo) e o nó escreve no log o hardware que mediu, para você conferir.

## Limites do Kaggle (fontes secundárias; confirme em kaggle.com/docs/notebooks)
Não consegui abrir as páginas oficiais; os números abaixo vêm de guias de terceiros e **podem ter mudado**. O nó **mede** o hardware de verdade e mostra no botão "Testar o nó Kaggle".

| Item | Valor reportado |
|---|---|
| GPU grátis | ~30 h/semana (T4×2 ou P100), cota variável, reinicia por semana |
| Sessão | até ~12 h (CPU/GPU), 9 h (TPU); sessão interativa ociosa é encerrada |
| RAM | ~29 GB em notebook com GPU |
| VRAM | T4×2 = 2×15 GiB (≈30 GiB, **separadas por placa**); P100 = 16 GiB |
| Disco | ~20 GB em `/kaggle/working` |
| Internet | precisa ser ligada no notebook (exige telefone verificado) |

## Termos
Fontes: [kaggle.com/terms](https://www.kaggle.com/terms) e [kaggle.com/aup](https://www.kaggle.com/aup) (não consegui lê-las por inteiro). O que se viu: o uso é **pessoal e não comercial**, sem beneficiar terceiros. Por isso o nó é desenhado só para **você**: exige token, aceita pouco ritmo (60 req/min, 2 simultâneas) e não deve ser compartilhado nem vendido. Não burla cota nenhuma: respeita o teto de sessão (`--max-horas`, padrão 11) e para sozinho. Leia os termos antes de usar; se algum ponto proibir túnel/servidor, **não use**. O túnel (Cloudflare Quick Tunnel) é, segundo a Cloudflare, para testes, sem garantia de disponibilidade e **sem SSE**, por isso o Max pede respostas inteiras a este nó.

## RAM e VRAM: o que conta e o que não conta (instruções, seção 5)
- Um nó Kaggle dá ~29 GiB de RAM + ~30 GiB de VRAM **dele**. Não é memória compartilhada com o Max, com a Vercel nem com outros nós: nada se soma a 64 GiB.
- Modelos grandes (GPT-OSS 120B ≈ 60 GB+) **não cabem** em 30 GiB de VRAM. O nó escolhe pelo hardware medido: ≥28 GB de VRAM → Qwen3-30B-A3B (Q4); ≥13,5 GB → GPT-OSS 20B; senão Qwen3-4B. Os nomes dos arquivos no Hugging Face foram escritos de memória: o nó confere se existem antes de baixar e, se não, para e pede `--hf-repo/--hf-arquivo`.
- A memória só "existe" enquanto a sessão estiver ligada. Contabilize-a como capacidade temporária, e só depois de o nó imprimir a medição.

## Passo a passo (o que precisa de você)
1. Conta no [kaggle.com](https://www.kaggle.com): faça login e **verifique o telefone** (Settings → Phone verification). Sem isso não há Internet nem GPU no notebook.
2. Crie um token seu para o nó: `python -c "import secrets;print(secrets.token_urlsafe(32))"`. Guarde-o (é a senha do nó). **Não o coloque no GitHub.**
3. **Jeito A (pelo site):** New Notebook → File → Import → envie `kaggle/maximus_kaggle_no.ipynb`. Em Settings: Accelerator **GPU T4 x2**, Internet **On**. Em Add-ons → Secrets crie `MAXIMUS_NODE_TOKEN` (o token do passo 2) e, opcional, `MAXIMUS_URL` (o endereço do seu Max, para ele achar o túnel sozinho). Rode, ou use Save Version → Save & Run All.
4. **Jeito B (pelo computador):** em kaggle.com/settings → API → *Create New Token* (baixa `kaggle.json` para `~/.kaggle/`; nunca o envie ao repositório), `pip install kaggle`, depois `python kaggle/enviar.py --usuario SEU_USUARIO`. Ele envia e executa o notebook; o segredo do passo 3 ainda é criado no site na primeira vez. Rode de novo o mesmo comando para **retomar** depois que a sessão cair.
5. O log mostra o hardware medido e `NÓ NO AR. Endereço: https://….trycloudflare.com`.
6. No Max: Conexões → Conselho de IAs → **Nó Kaggle**: cole `ENDEREÇO|SEU_TOKEN`, clique **Testar o nó Kaggle** (mostra GPU, VRAM, RAM e disco medidos), marque o modelo e salve.

## Registro automático do endereço (opcional)
O endereço muda a cada sessão. Com `MAXIMUS_URL` definido e o armazenamento Blob da Vercel ligado no seu Max (`BLOB_READ_WRITE_TOKEN`, o mesmo do cofre), o nó anuncia o endereço novo a cada minuto (só um valor derivado do token viaja; o token não). Ao clicar em "Testar o nó Kaggle" com o endereço velho, o Max busca o novo sozinho. Sem Blob, cole o endereço à mão. Hospedagem fora da Vercel: o registro depende desse armazenamento (ainda não há adaptador para outro).

## Fallback e retomada
- Sessão caiu / túnel morto: a voz Kaggle falha na hora (o túnel responde erro) e uma **reserva** do conselho assume, com a troca registrada no painel "Como pensei". Nada trava.
- O nó reinicia sozinho o modelo e o túnel se caírem, e anuncia o endereço novo.
- Acabou a sessão (teto de horas) ou a cota semanal: o nó não tenta driblar nada; rode de novo quando a cota voltar. O Kaggle também tem execução agendada de notebooks; confira nas opções do notebook se está disponível na sua conta.
- O modelo é baixado de novo a cada sessão (o disco do Kaggle não persiste entre sessões); guardá-lo como Dataset privado acelera, mas não está automatizado.

## Segurança
- Token só como Segredo do Kaggle; nunca impresso, gravado ou enviado. Toda rota do nó exige `Authorization: Bearer`, comparado em tempo constante.
- Só 3 rotas, corpo ≤ 256 KB, `max_tokens` ≤ 4096, 2 pedidos simultâneos, 60/min.
- O servidor do Max só fala com `https://*.trycloudflare.com` (sem porta, usuário, caminho, IP ou redirecionamento); outros domínios (túnel nomeado) só pela lista `MAXIMUS_KAGGLE_HOSTS`.
- O endereço do túnel é secreto-por-obscuridade; a defesa real é o token.

## Arquivos
`maximus_kaggle_node.py` (o nó) · `maximus_kaggle_no.ipynb` (gerado por `gerar_notebook.py`; não edite à mão) · `enviar.py` · testes em `tests/test_kaggle_node.py`, `tests/kaggle*.test.ts`.
