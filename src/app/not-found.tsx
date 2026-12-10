import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <span className="reactor big" aria-hidden="true" />
      <h1>Página não encontrada</h1>
      <p>Esse endereço não existe no MAXIMUS.</p>
      <Link href="/">Voltar ao painel</Link>
    </main>
  );
}
