import { Emblema } from "@/components/Emblema";
import { estadoDoPortao } from "@/lib/acesso";

export const dynamic = "force-dynamic";
export const metadata = { title: "Entrar · MAXIMUS", robots: { index: false, follow: false } };

const MENSAGENS: Record<string, string> = {
  senha: "Senha incorreta.",
  espera: "Muitas tentativas. Aguarde um minuto.",
  origem: "Origem não permitida. Abra o endereço do MAXIMUS e tente de novo.",
  invalido: "Pedido inválido.",
  grande: "Pedido grande demais.",
  "senha-curta": "O portão está ativo, mas a senha configurada no servidor tem menos de 16 caracteres. Defina uma maior.",
  desligado: "O portão está desligado neste servidor (MAXIMUS_ACESSO não definida).",
};

export default async function Acesso({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { erro } = await searchParams;
  const estado = estadoDoPortao();
  const msg = erro ? (MENSAGENS[erro] ?? "Não foi possível entrar.") : estado.motivo === "senha-curta" ? MENSAGENS["senha-curta"] : "";
  return (
    <main className="lost">
      <span className="emblema"><Emblema size={64} /></span>
      <h1>MAXIMUS</h1>
      <p>Sistema privado. Entre com a senha do proprietário.</p>
      <form className="entrada" method="post" action="/api/acesso">
        <label htmlFor="senha">Senha</label>
        <input id="senha" name="senha" type="password" autoComplete="current-password" required maxLength={256} autoFocus />
        {msg ? <p className="erro" role="alert">{msg}</p> : null}
        <button type="submit">Entrar</button>
      </form>
    </main>
  );
}
