"use client";

import { useState } from "react";
import { abrirBackup, coletar, criarBackup, restaurarChaves } from "@/lib/backup";
import { listarDocs, salvarDoc } from "@/lib/docs";

/** Backup cifrado em arquivo (senha + Argon2id + cifra em duas camadas). Nada é enviado; segredos de IA e logins não entram. */
export default function BackupLocal() {
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const exportar = async (f: FormData) => {
    setOcupado(true);
    setMsg("");
    try {
      const { c, excluidas } = coletar(localStorage, await listarDocs());
      const arq = await criarBackup(c, String(f.get("senha") ?? ""));
      const url = URL.createObjectURL(new Blob([JSON.stringify(arq)], { type: "application/json" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `maximus-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setMsg(`Backup salvo: ${Object.keys(c.chaves).length} áreas de dados e ${c.docs.length} documento(s). Não incluí ${excluidas.length} item(ns) com segredos; entre com as chaves de novo após restaurar.`);
    } catch (e) {
      setMsg((e as Error).message);
    }
    setOcupado(false);
  };
  const restaurar = async (f: FormData) => {
    setOcupado(true);
    setMsg("");
    try {
      const arq = f.get("arquivo");
      if (!(arq instanceof File) || arq.size === 0 || arq.size > 30_000_000) throw new Error("Escolha o arquivo de backup (até 30 MB).");
      const c = await abrirBackup(JSON.parse(await arq.text()), String(f.get("senha2") ?? ""));
      const n = restaurarChaves(localStorage, c);
      for (const d of c.docs.slice(0, 200)) await salvarDoc(d);
      setMsg(`Restaurado: ${n} áreas de dados e ${Math.min(200, c.docs.length)} documento(s). Recarregue a página.`);
    } catch (e) {
      setMsg((e as Error).message === "Unexpected end of JSON input" ? "Arquivo inválido." : (e as Error).message);
    }
    setOcupado(false);
  };
  return (
    <article className="cartao-conexao">
      <header><h3>Backup cifrado (arquivo)</h3></header>
      <p>Guarda suas tarefas, conversas, memória dos agentes, salas e documentos num arquivo protegido por senha (12+ caracteres). Sem a senha ninguém abre, nem eu. Restaurar sobrescreve as áreas de dados com o conteúdo do arquivo.</p>
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); void exportar(new FormData(e.currentTarget)); }}>
        <label htmlFor="bk-senha">Senha do backup</label>
        <input id="bk-senha" name="senha" type="password" autoComplete="new-password" minLength={12} required />
        <button type="submit" className="ask" disabled={ocupado}>{ocupado ? "Trabalhando…" : "Criar backup"}</button>
      </form>
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); void restaurar(new FormData(e.currentTarget)); }}>
        <input name="arquivo" type="file" accept="application/json,.json" aria-label="Arquivo de backup" required />
        <input name="senha2" type="password" autoComplete="current-password" aria-label="Senha para restaurar" required />
        <button type="submit" className="ask" disabled={ocupado}>Restaurar</button>
      </form>
      {msg && <p role="status">{msg}</p>}
    </article>
  );
}
