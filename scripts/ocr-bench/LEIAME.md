# Medição de precisão do OCR

Mede o acerto por caractere (1 − distância de Levenshtein / tamanho) do OCR da Biblioteca, de ponta a ponta:
envia as imagens pela tela "Meus documentos" e compara o texto guardado com o gabarito.

Conjunto usado em 13/12/2026 (gerado com Pillow: fontes Liberation/DejaVu/Free, 13–26 px):
- **b0–b5, impressão limpa** (fundo branco ou cinza, JPEG 70, ruído leve, desfoque leve, rotação de 0,8°): **99,6% em média** (100, 100, 100, 99,2, 98,3, 100).
- **c0–c5, degradado** (13–19 px, 3% dos pixels com ruído, rotação até 1,2°, JPEG 65, PDF escaneado a 150 dpi): 77,8% a 100% (média 92,9%).
- Total dos 12: 96,2%. Antes das melhorias (motor "fast", sem pré-processamento) o primeiro lote dava 96,9%.

O que fez diferença: modelo `tessdata_best` de português, ampliação para ~300 dpi, OCR em duas versões
(cinza e mediana+Otsu) ficando a de maior confiança, e descarte de ruído pela confiança de cada palavra.
Texto muito pequeno com ruído pesado continua abaixo de 99%: o número aparece no documento (OCR N%) para conferir.

Uso: `npx next start -p 3091` e `node scripts/ocr-bench/medir.js 3091 v` com `truth.json` e as imagens em /tmp/bench.
