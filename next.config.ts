import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["three"],
  // @diffusionstudio/vits-web (voz neural) carrega um ramo de Node com require("fs") que nunca roda no navegador.
  turbopack: { resolveAlias: { fs: { browser: "./src/lib/voz/vazio.ts" } } },
  async headers() {
    // Cabeçalhos estáticos. A CSP (com nonce por requisição) é aplicada em src/proxy.ts.
    return [
      {
        // Motor de OCR (Tesseract) empacotado no próprio site: o worker usa importScripts, que o Trusted Types da página recusaria.
        // Estes arquivos são estáticos e do próprio projeto; recebem uma CSP própria, fechada (só 'self' e WebAssembly).
        source: "/vendor/ocr/:path*",
        headers: [{ key: "Content-Security-Policy", value: "default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'" }],
      },
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          { key: "X-DNS-Prefetch-Control", value: "off" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(self), geolocation=(), payment=(), usb=(), interest-cohort=(), microphone=(self), fullscreen=(self)",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

export default config;
