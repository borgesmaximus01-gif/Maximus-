import { connection } from "next/server";
import Shell from "@/components/Shell";

export default async function Page() {
  // Renderização dinâmica: necessária para o nonce da CSP ser gerado a cada requisição.
  await connection();
  return (
    <main>
      <Shell />
    </main>
  );
}
