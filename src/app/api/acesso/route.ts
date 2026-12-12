import { NextResponse } from "next/server";
import { SEM_CACHE } from "@/lib/apiguard";
import { clientIp, isSameOrigin, SlidingWindowLimiter } from "@/lib/security";
import { cookieDeSessao, cookieEncerrado, criarSessao, estadoDoPortao, senhaConfere } from "@/lib/acesso";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/*
 * Entrada do dono. POST (formulário ou JSON) com { senha }: confere em tempo constante e abre a sessão (cookie HttpOnly, SameSite=Strict).
 * DELETE encerra a sessão deste aparelho. GET devolve só se o portão está ativo (sem expor nada sensível).
 * Tentativas limitadas por IP e no total (memória da instância: reduz força bruta, não é a única barreira: a senha tem de ter 16+ caracteres).
 */
const confia = () => process.env.VERCEL === "1" || process.env.MAXIMUS_TRUST_PROXY === "1";
const porIp = new SlidingWindowLimiter(5, 60_000);
const todos = new SlidingWindowLimiter(30, 60_000, 4);
const producao = () => process.env.NODE_ENV === "production";
const base = (req: Request) => new URL(req.url);

export async function GET() {
  const e = estadoDoPortao();
  return NextResponse.json({ ativo: e.ativo, motivo: e.motivo }, { headers: SEM_CACHE });
}

export async function POST(req: Request) {
  const html = !(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json");
  const volta = (erro: string, status: number, extra?: HeadersInit) =>
    html
      ? NextResponse.redirect(new URL(`/acesso?erro=${erro}`, base(req)), { status: 303, headers: { ...SEM_CACHE, ...extra } })
      : NextResponse.json({ error: erro }, { status, headers: { ...SEM_CACHE, ...extra } });

  if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) return volta("origem", 403);
  const g = todos.check("all");
  const i = porIp.check(clientIp(req.headers, confia()));
  if (!g.ok || !i.ok) return volta("espera", 429, { "Retry-After": String(Math.max(g.retryAfterSec, i.retryAfterSec)) });
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return volta("grande", 413);

  const estado = estadoDoPortao();
  if (!estado.ativo) return volta("desligado", 409);
  if (estado.motivo === "senha-curta") return volta("senha-curta", 503);

  let senha = "";
  try {
    if (html) senha = String((await req.formData()).get("senha") ?? "");
    else senha = String(((await req.json()) as { senha?: unknown }).senha ?? "");
  } catch {
    return volta("invalido", 400);
  }
  if (senha.length === 0 || senha.length > 256 || !(await senhaConfere(senha))) return volta("senha", 401);

  const cookie = cookieDeSessao(await criarSessao(), producao());
  const res = html
    ? NextResponse.redirect(new URL("/", base(req)), { status: 303, headers: SEM_CACHE })
    : NextResponse.json({ ok: true }, { headers: SEM_CACHE });
  res.headers.append("Set-Cookie", cookie);
  return res;
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req.headers.get("origin"), req.headers.get("host"), req.headers.get("sec-fetch-site"))) return NextResponse.json({ error: "origem" }, { status: 403, headers: SEM_CACHE });
  const res = NextResponse.json({ ok: true }, { headers: SEM_CACHE });
  res.headers.append("Set-Cookie", cookieEncerrado(producao()));
  return res;
}
