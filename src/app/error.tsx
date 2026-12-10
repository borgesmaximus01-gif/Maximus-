"use client";

import { Emblema } from "@/components/Emblema";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="lost">
      <span className="emblema"><Emblema size={64} /></span>
      <h1>Algo saiu do previsto</h1>
      <p>O painel encontrou um erro. Seus dados salvos neste navegador não foram afetados.</p>
      <button onClick={() => retry()}>Tentar de novo</button>
    </main>
  );
}
