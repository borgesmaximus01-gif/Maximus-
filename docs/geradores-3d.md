# Geradores 3D pedidos pelo dono ("Scooter" e "Blender") — avaliação

**Status: avaliação e decisão. Nada foi integrado.** O pedido veio por voz; os nomes podem estar distorcidos.

## O que cada nome provavelmente é
- **"Blender"**: duas leituras. (a) o próprio Blender (GPL, gratuito), que modela e renderiza; (b) `ahujasid/blender-mcp` (MIT, segundo listagens de terceiros; confirmar no LICENSE do repositório), um servidor MCP + add-on que deixa uma IA comandar um Blender aberto.
- **"Scooter"**: não encontrei nenhum projeto 3D aberto com esse nome numa busca. **Escolha provável: um gerador de imagem/texto para 3D**, e os candidatos abertos são TripoSR, TRELLIS (Microsoft, MIT segundo a página do modelo) e Hunyuan3D 2.x. **Hunyuan3D tem licença comunitária com restrição geográfica (UE, Reino Unido, Coreia do Sul) e de uso das saídas: não adotar sem decisão do dono.** TripoSR e TRELLIS são os mais seguros; confirmar o LICENSE de cada repositório antes de usar.

## Viabilidade (custo R$ 0,00)
| Item | Onde rodaria | Situação | Por quê |
|---|---|---|---|
| Blender + blender-mcp | no PC do dono, pela ponte local (`ponte/`) | dependente de autorização | exige Blender instalado e aberto no PC e permissão explícita para a IA controlá-lo; não roda no navegador nem no serverless |
| TripoSR / TRELLIS | nó com GPU gratuito (o app já tem o nó Kaggle em `src/lib/kaggle.ts`) | dependente de infraestrutura | precisam de GPU e Python; cota gratuita limitada; não rodam na Vercel |
| Modelos gerados no app | visualizador glTF/GLB já existente (Three.js) | viável | o formato de troca é GLB; o app só precisa importar e exibir |

## Caminho proposto (não executado)
1. Contrato: o gerador devolve **GLB** (ou OBJ convertido) + metadados (fonte, licença do modelo, prompt, hash).
2. Adaptador "gerador 3D" no nó Kaggle (TripoSR primeiro: menor, licença permissiva), com fila e cota.
3. Importar o GLB no Estúdio 3D e na Biblioteca de modelos, com otimização (Draco/Meshopt) no cliente.
4. Blender local: só pela ponte, com confirmação por ação e registro em log.

**Critério de aceite:** uma imagem real entra, um GLB válido sai, abre e gira no Estúdio 3D, com tempo e cota registrados. Sem isso, continua "ausente".

Fontes (secundárias, não substituem o LICENSE oficial): [comparativo de geradores 3D abertos](https://www.cmarix.com/blog/top-open-source-ai-models-for-3d-image-generation/), [guia gratuito imagem→3D](https://www.scriptbyai.com/best-free-ai-image-to-3d-generators/), [listagem do blender-mcp](https://awesome.ecosyste.ms/projects/github.com%2Fahujasid%2Fblender-mcp).
