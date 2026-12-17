"use client";

import { useState } from "react";

/** Tela de acesso do dono (só aparece com MAXIMUS_ACESSO=privado). O token nunca fica salvo no navegador: vira cookie HttpOnly. */
export default function Acesso() {
  const [msg, setMsg] = useState("");
  async function entrar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const token = String(new FormData(e.currentTarget).get("token") ?? "");
    const r = await fetch("/api/acesso", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }), credentials: "same-origin" });
    if (r.ok) location.replace("/");
    else setMsg(r.status === 404 ? "O acesso privado não está ligado neste servidor." : r.status === 429 ? "Muitas tentativas. Aguarde um minuto." : "Token recusado.");
  }
  return (
    <main>
      <form onSubmit={entrar} aria-labelledby="t-acesso">
        <h1 id="t-acesso">MAXIMUS · acesso do dono</h1>
        <label>
          Token do dono
          <input name="token" type="password" autoComplete="current-password" required maxLength={200} />
        </label>
        <button type="submit" className="ask">Entrar</button>
        <p role="status">{msg}</p>
      </form>
    </main>
  );
}
