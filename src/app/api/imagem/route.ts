import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, falha, soPost } from "@/lib/apiguard";
import { PROMPT_IMG_MAX, promptPermitido, validarImagem } from "@/lib/imagem";
import { llmConfig } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Geração de imagem: { prompt } -> { mime, b64 }.
 * Usa o endpoint de imagens no formato da OpenAI (POST {base}/images/generations) do gateway configurado.
 * O modelo vem de MAXIMUS_IMAGE_MODEL (um ID de imagem listado em /v1/models do gateway); sem ele, a rota diz que não está configurada.
 * A resposta do provedor nunca é repassada como veio: só sai PNG, JPEG ou WebP conferido pelos primeiros bytes.
 */
const entrada = criarPorteiro(Number(process.env.MAXIMUS_RATE_IMAGEM) || 3, 30, 2_000);
const Corpo = z.object({ prompt: z.string().trim().min(3).max(PROMPT_IMG_MAX) }).strict();

export async function POST(req: Request) {
  const e = await entrada(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, `Descreva a imagem em 3 a ${PROMPT_IMG_MAX} caracteres.`);
  if (!promptPermitido(p.data.prompt)) return falha(422, "Não posso gerar esse tipo de imagem.");

  const key = process.env.AI_GATEWAY_API_KEY;
  const modelo = process.env.MAXIMUS_IMAGE_MODEL;
  if (!key || !modelo) return falha(503, "A geração de imagem não está configurada neste servidor. Falta a chave do gateway ou o modelo de imagem (MAXIMUS_IMAGE_MODEL).");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60_000);
  try {
    const res = await fetch(`${llmConfig().base}/images/generations`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: modelo, prompt: p.data.prompt, n: 1, size: "1024x1024", response_format: "b64_json" }),
    });
    if (!res.ok) return falha(502, res.status === 429 ? "O serviço de imagens está ocupado. Tente de novo em instantes." : "O serviço de imagens recusou ou falhou nesse pedido.");
    const texto = await res.text();
    if (texto.length > 9_000_000) return falha(502, "Resposta de imagem grande demais.");
    const j = JSON.parse(texto) as { data?: { b64_json?: unknown }[] };
    const img = validarImagem(j.data?.[0]?.b64_json);
    if (!img) return falha(502, "O serviço de imagens devolveu algo que não é uma imagem válida.");
    return NextResponse.json(img, { headers: SEM_CACHE });
  } catch {
    return falha(502, "O serviço de imagens não respondeu agora.");
  } finally {
    clearTimeout(timer);
  }
}

export const GET = soPost();
export const PUT = GET;
export const PATCH = GET;
export const DELETE = GET;
