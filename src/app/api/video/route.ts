import { NextResponse } from "next/server";
import { z } from "@/lib/zod";
import { SEM_CACHE, criarPorteiro, criarPorteiroGet, falha, soPost } from "@/lib/apiguard";
import { PROMPT_VID_MAX, SEGUNDOS_VALIDOS, idValido, lerEstado, promptVideoPermitido } from "@/lib/videoia";
import { llmConfig } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Geração de vídeo por IA, em três passos que o navegador encadeia:
 *   POST /api/video {prompt, segundos}  -> { id }            cria a tarefa
 *   GET  /api/video?id=...              -> { estado, ... }   consulta (o navegador pergunta de poucos em poucos segundos)
 *   GET  /api/video/arquivo?id=...      -> o vídeo           entrega o MP4/WebM já conferido
 * Formato do provedor: o de "tarefas de vídeo" da OpenAI (POST {base}/videos, GET {base}/videos/{id}). NÃO foi confirmado
 * com o gateway real; o modelo vem de MAXIMUS_VIDEO_MODEL e, sem ele ou sem chave, tudo responde 503.
 */
const criar = criarPorteiro(Number(process.env.MAXIMUS_RATE_VIDEO) || 2, 10, 2_000);
const consultar = criarPorteiroGet(60, 600);
const Corpo = z.object({ prompt: z.string().trim().min(3).max(PROMPT_VID_MAX), segundos: z.number().int().optional() }).strict();

const naoConfigurado = () => falha(503, "A geração de vídeo não está configurada neste servidor. Falta a chave do gateway ou o modelo de vídeo (MAXIMUS_VIDEO_MODEL).");

export async function POST(req: Request) {
  const e = await criar(req);
  if ("res" in e) return e.res;
  const p = Corpo.safeParse(e.json);
  if (!p.success) return falha(400, `Descreva o vídeo em 3 a ${PROMPT_VID_MAX} caracteres.`);
  const segundos = p.data.segundos ?? 4;
  if (!(SEGUNDOS_VALIDOS as readonly number[]).includes(segundos)) return falha(400, "Duração inválida: use 4, 8 ou 12 segundos.");
  if (!promptVideoPermitido(p.data.prompt)) return falha(422, "Não posso gerar esse tipo de vídeo.");
  const key = process.env.AI_GATEWAY_API_KEY;
  const modelo = process.env.MAXIMUS_VIDEO_MODEL;
  if (!key || !modelo) return naoConfigurado();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch(`${llmConfig().base}/videos`, {
      method: "POST",
      signal: ctrl.signal,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ model: modelo, prompt: p.data.prompt, seconds: String(segundos), size: "1280x720" }),
    });
    if (!res.ok) return falha(502, res.status === 429 ? "O serviço de vídeo está ocupado. Tente de novo em instantes." : "O serviço de vídeo recusou ou falhou nesse pedido.");
    const j = (await res.json()) as { id?: unknown };
    if (!idValido(j.id)) return falha(502, "O serviço de vídeo devolveu uma resposta inesperada.");
    return NextResponse.json({ id: j.id }, { headers: SEM_CACHE });
  } catch {
    return falha(502, "O serviço de vídeo não respondeu agora.");
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: Request) {
  const bloqueio = consultar(req);
  if (bloqueio) return bloqueio;
  const url = new URL(req.url);
  const extras = [...url.searchParams.keys()].filter((k) => k !== "id");
  const id = url.searchParams.get("id");
  if (extras.length || url.searchParams.getAll("id").length !== 1 || !idValido(id)) return falha(400, "Identificador inválido.");
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key || !process.env.MAXIMUS_VIDEO_MODEL) return naoConfigurado();

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(`${llmConfig().base}/videos/${encodeURIComponent(id)}`, { signal: ctrl.signal, headers: { Authorization: `Bearer ${key}` } });
    if (!res.ok) return falha(res.status === 404 ? 404 : 502, res.status === 404 ? "Tarefa de vídeo não encontrada." : "O serviço de vídeo não respondeu agora.");
    return NextResponse.json(lerEstado(await res.json()), { headers: SEM_CACHE });
  } catch {
    return falha(502, "O serviço de vídeo não respondeu agora.");
  } finally {
    clearTimeout(timer);
  }
}

export const PUT = soPost();
export const PATCH = PUT;
export const DELETE = PUT;
