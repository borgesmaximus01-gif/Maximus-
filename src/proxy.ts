import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_SESSAO, caminhoAberto, estadoDoPortao, sessaoValida } from "./lib/acesso";

/**
 * Proxy (antigo middleware): gera um nonce por requisição e aplica a CSP.
 * Os demais cabeçalhos de segurança estão em next.config.ts.
 */
export async function proxy(request: NextRequest) {
  // Portão de acesso do dono (Estatuto §61): com MAXIMUS_ACESSO definida, nada abre sem sessão válida. Rotas /api recebem 401; páginas vão para /acesso.
  if (estadoDoPortao().ativo) {
    const { pathname } = request.nextUrl;
    if (!caminhoAberto(pathname) && !(await sessaoValida(request.cookies.get(COOKIE_SESSAO)?.value))) {
      const sem = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
      if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Acesso restrito ao proprietário." }, { status: 401, headers: sem });
      return NextResponse.redirect(new URL("/acesso", request.url), { status: 303, headers: sem });
    }
  }
  const nonce = btoa(crypto.randomUUID());
  const isDev = process.env.NODE_ENV === "development";

  // Voz neural aberta (Piper no navegador): ONNX Runtime e fonemizador são servidos de /voz (mesma origem); só os pesos da voz vêm do Hugging Face,
  // que já está no connect-src. Nenhum CDN entra na política.
  // Texturas abertas (Poly Haven, CC0): entram no `img-src` e no `connect-src` por padrão; NEXT_PUBLIC_TEXTURAS_ABERTAS=0 os remove.
  const texturas = process.env.NEXT_PUBLIC_TEXTURAS_ABERTAS !== "0" ? " https://dl.polyhaven.org" : "";
  const csp = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' permite só compilar WebAssembly (leitor de mãos do modo câmera); eval de JS continua proibido.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""}`,
    // Produção: <style>/<link> só com nonce e NENHUM atributo style="" no HTML (o app aplica estilos pelo CSSOM, ver lib/estilo.ts).
    // Dev: o Next injeta <style> e atributos próprios (HMR/overlay); com nonce presente 'unsafe-inline' seria ignorado, então sem nonce.
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    isDev ? "style-src-attr 'unsafe-inline'" : "style-src-attr 'none'",
    // capas do Spotify e miniaturas do YouTube (só imagens; o código continua só daqui)
    "img-src 'self' blob: data: https://i.scdn.co https://*.scdn.co https://*.spotifycdn.com https://i.ytimg.com https://*.ggpht.com https://*.googleusercontent.com" + texturas,
    "font-src 'self'",
    // Spotify (login PKCE e API), YouTube Data API e a Ponte do PC, que só escuta em 127.0.0.1:47800 no computador do usuário.
    // Motores de IA locais do dono (Ollama 11434, llama.cpp 8080, vLLM 8000, SGLang 30000), só em 127.0.0.1: a conversa não passa pelo servidor.
    // huggingface.co/hf.co e raw.githubusercontent.com: só para baixar o modelo da "IA no seu aparelho" (pesos e programa da GPU).
    "connect-src 'self' https://accounts.spotify.com https://api.spotify.com https://www.googleapis.com https://gmail.googleapis.com http://127.0.0.1:47800 http://127.0.0.1:11434 http://127.0.0.1:8080 http://127.0.0.1:8000 http://127.0.0.1:30000 https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com" + texturas + (isDev ? " ws: wss:" : ""),
    "frame-src https://www.youtube-nocookie.com",
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    "manifest-src 'self'",
    // Trusted Types: nenhuma API que injeta HTML ou código (innerHTML, eval) aceita texto puro; só a política "default" do layout.
    "require-trusted-types-for 'script'",
    "trusted-types default",
    // sem upgrade-insecure-requests: ele trocaria http://127.0.0.1 (a ponte local) por https e quebraria a conexão.
    // O site em si já é só HTTPS (HSTS com preload em next.config.ts) e todo endereço externo acima é https.
  ].join("; ");

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|icon.svg|vendor/ocr/).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
