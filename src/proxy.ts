import { NextResponse, type NextRequest } from "next/server";

/**
 * Proxy (antigo middleware): gera um nonce por requisição e aplica a CSP.
 * Os demais cabeçalhos de segurança estão em next.config.ts.
 */
export function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const isDev = process.env.NODE_ENV === "development";

  // Voz neural aberta (Piper no navegador): a biblioteca busca o ONNX Runtime no cdnjs e o WASM do fonemizador no jsDelivr.
  // Entram na política por padrão (a voz neural liga sozinha); NEXT_PUBLIC_VOZ_NEURAL=0 os remove e a voz do aparelho fala.
  const neural = process.env.NEXT_PUBLIC_VOZ_NEURAL !== "0" ? " https://cdnjs.cloudflare.com https://cdn.jsdelivr.net" : "";
  // Texturas abertas (Poly Haven, CC0): entram no `img-src` e no `connect-src` por padrão; NEXT_PUBLIC_TEXTURAS_ABERTAS=0 os remove.
  const texturas = process.env.NEXT_PUBLIC_TEXTURAS_ABERTAS !== "0" ? " https://dl.polyhaven.org" : "";
  const csp = [
    "default-src 'self'",
    // 'wasm-unsafe-eval' permite só compilar WebAssembly (leitor de mãos do modo câmera); eval de JS continua proibido.
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'wasm-unsafe-eval'${neural}${isDev ? " 'unsafe-eval'" : ""}`,
    // Produção: <style>/<link> só com nonce e NENHUM atributo style="" no HTML (o app aplica estilos pelo CSSOM, ver lib/estilo.ts).
    // Dev: o Next injeta <style> e atributos próprios (HMR/overlay); com nonce presente 'unsafe-inline' seria ignorado, então sem nonce.
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    isDev ? "style-src-attr 'unsafe-inline'" : "style-src-attr 'none'",
    // capas do Spotify e miniaturas do YouTube (só imagens; o código continua só daqui)
    "img-src 'self' blob: data: https://i.scdn.co https://*.scdn.co https://*.spotifycdn.com https://i.ytimg.com https://*.ggpht.com https://*.googleusercontent.com" + texturas,
    "font-src 'self'",
    // Spotify (login PKCE e API), YouTube Data API e a Ponte do PC, que só escuta em 127.0.0.1:47800 no computador do usuário.
    // huggingface.co/hf.co e raw.githubusercontent.com: só para baixar o modelo da "IA no seu aparelho" (pesos e programa da GPU).
    "connect-src 'self' https://accounts.spotify.com https://api.spotify.com https://www.googleapis.com http://127.0.0.1:47800 https://huggingface.co https://*.huggingface.co https://*.hf.co https://raw.githubusercontent.com" + neural + texturas + (isDev ? " ws: wss:" : ""),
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
      source: "/((?!_next/static|_next/image|favicon.ico|icon.svg).*)",
      missing: [
        { type: "header", key: "next-router-prefetch" },
        { type: "header", key: "purpose", value: "prefetch" },
      ],
    },
  ],
};
