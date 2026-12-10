"use client";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  return (
    <main className="lost">
      <span className="reactor big" aria-hidden="true" />
      <h1>Algo saiu do previsto</h1>
      <p>O painel encontrou um erro. Seus dados salvos neste navegador não foram afetados.</p>
      <button onClick={() => retry()}>Tentar de novo</button>
    </main>
  );
}
