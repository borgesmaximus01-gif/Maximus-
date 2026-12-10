import type { Metadata, Viewport } from "next";
import "@fontsource/chakra-petch/300.css";
import "@fontsource/chakra-petch/500.css";
import "@fontsource/chakra-petch/600.css";
import "@fontsource-variable/hanken-grotesk";
import "./globals.css";

export const metadata: Metadata = {
  title: "MAXIMUS — seu treinador pessoal de vida",
  description: "Inteligência pessoal no estilo JARVIS: treino, nutrição, sono, mente, finanças, carreira e hábitos em um só painel.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#06080c", colorScheme: "dark", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>{children}</body>
    </html>
  );
}
