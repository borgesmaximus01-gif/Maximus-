import { SEM_CACHE, criarPorteiroGet, falha, soGet } from "@/lib/apiguard";
import { VIDEO_IA_MAX_BYTES, idValido } from "@/lib/videoia";
import { tipoDeVideo } from "@/lib/video";
import { llmConfig } from "@/lib/llmstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/* Entrega o vídeo pronto. O conteúdo do provedor só passa se começar como MP4 ou WebM de verdade e couber no limite. */
const porteiro = criarPorteiroGet(6, 60);

export async function GET(req: Request) {
  const bloqueio = porteiro(req);
  if (bloqueio) return bloqueio;
  const url = new URL(req.url);
  const extras = [...url.searchParams.keys()].filter((k) => k !== "id");
  const id = url.searchParams.get("id");
  if (extras.length || url.searchParams.getAll("id").length !== 1 || !idValido(id)) return falha(400, "Identificador inválido.");
  const key = process.env.AI_GATEWAY_API_KEY;
  if (!key || !process.env.MAXIMUS_VIDEO_MODEL) return falha(503, "A geração de vídeo não está configurada neste servidor.");

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 90_000);
  try {
    const res = await fetch(`${llmConfig().base}/videos/${encodeURIComponent(id)}/content`, { signal: ctrl.signal, headers: { Authorization: `Bearer ${key}` } });
    if (!res.ok || !res.body) return falha(res.status === 404 ? 404 : 502, "O vídeo não está disponível.");
    const declarado = Number(res.headers.get("content-length") ?? 0);
    if (declarado > VIDEO_IA_MAX_BYTES) return falha(502, "O vídeo é grande demais.");
    const reader = res.body.getReader();
    const partes: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > VIDEO_IA_MAX_BYTES) {
        await reader.cancel();
        return falha(502, "O vídeo é grande demais.");
      }
      partes.push(value);
    }
    const corpo = Buffer.concat(partes);
    const tipo = tipoDeVideo(corpo.subarray(0, 16));
    if (!tipo) return falha(502, "O serviço de vídeo devolveu um arquivo que não é um vídeo válido.");
    return new Response(corpo, { headers: { ...SEM_CACHE, "Content-Type": tipo === "mp4" ? "video/mp4" : "video/webm", "Content-Length": String(corpo.length), "Content-Disposition": "inline" } });
  } catch {
    return falha(502, "O serviço de vídeo não respondeu agora.");
  } finally {
    clearTimeout(timer);
  }
}

export const POST = soGet();
export const PUT = POST;
export const PATCH = POST;
export const DELETE = POST;
