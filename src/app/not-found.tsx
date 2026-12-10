import Link from "next/link";
import { Emblema } from "@/components/Emblema";

export default function NotFound() {
  return (
    <main className="lost">
      <span className="emblema"><Emblema size={64} /></span>
      <h1>Página não encontrada</h1>
      <p>Esse endereço não existe no MAXIMUS.</p>
      <Link href="/">Voltar ao painel</Link>
    </main>
  );
}
