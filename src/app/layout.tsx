import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "@fontsource/cormorant-garamond/300.css";
import "@fontsource/cormorant-garamond/500.css";
import "@fontsource/cormorant-garamond/600.css";
import "@fontsource/jost/300.css";
import "@fontsource/jost/400.css";
import "@fontsource/jost/500.css";
import "@fontsource/jost/600.css";
import "./globals.css";
import "./redesign.css";

export const metadata: Metadata = {
  title: "MAXIMUS — seu treinador pessoal de vida",
  description: "Inteligência pessoal no estilo JARVIS: treino, nutrição, sono, mente, finanças, carreira e hábitos em um só painel.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#050506", colorScheme: "dark", width: "device-width", initialScale: 1 };

/**
 * Política "default" de Trusted Types, executada antes de qualquer outro script.
 * O Next/Turbopack carrega os blocos de JavaScript atribuindo `script.src` (e o pdf.js cria um Worker): isso só passa
 * se a URL for da mesma origem. Não há política para HTML nem para código: innerHTML, eval e afins ficam bloqueados.
 */
const POLITICA_TT =
  'if(window.trustedTypes&&trustedTypes.createPolicy){trustedTypes.createPolicy("default",{createScriptURL:function(u){var x=new URL(u,location.href);if(x.origin===location.origin)return u;throw new TypeError("URL de script de outra origem bloqueada")}})}';

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="pt-BR">
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: POLITICA_TT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
