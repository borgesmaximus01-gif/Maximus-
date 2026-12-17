"use client";

import { useEffect, useState } from "react";
import { ECOSSISTEMA, POR_ID } from "@/lib/nucleo/agentes";
import { apagarSala, concluirTarefa, criarSala, decisao, ideiaEmTarefa, importarConversa, mensagem, salas, tarefa, type Sala } from "@/lib/cowork";

/** Cowork: salas privadas, só neste navegador. Guarda mensagens, tarefas, decisões e conversas importadas (como dado). */
export default function Cowork() {
  const [lista, setLista] = useState<Sala[]>([]);
  const [aberta, setAberta] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const recarrega = () => setLista(salas(localStorage));
  useEffect(recarrega, []);
  const s = lista.find((x) => x.id === aberta) ?? null;
  const val = (f: HTMLFormElement, n: string) => String(new FormData(f).get(n) ?? "");
  return (
    <article className="cartao-conexao">
      <header>
        <h3>Cowork: salas privadas</h3>
        <span className="selo">{lista.length} sala{lista.length === 1 ? "" : "s"}</span>
      </header>
      <p>Salas entre você, o Max e os agentes que você escolher. Ficam só neste navegador. Conversas importadas entram como registro, nunca como ordem. A resposta dos agentes na sala depende de inferência real e ainda não está ligada aqui.</p>
      <form onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const p = val(f, "part").split(",").map((x) => x.trim()).filter(Boolean); const n = criarSala(localStorage, val(f, "nome"), p); setAviso(n ? "" : "Não consegui criar (nome vazio ou limite de 50 salas)."); if (n) { f.reset(); setAberta(n.id); } recarrega(); }} className="linha-form">
        <input name="nome" placeholder="Nome da sala" maxLength={60} required aria-label="Nome da sala" />
        <input name="part" placeholder="Agentes (ids: invictus, royal…)" aria-label="Agentes participantes" list="ids-agentes" />
        <datalist id="ids-agentes">{ECOSSISTEMA.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}</datalist>
        <button type="submit" className="ask">Criar sala</button>
      </form>
      {aviso && <p role="status">{aviso}</p>}
      <ul>
        {lista.map((x) => (
          <li key={x.id}>
            <button type="button" className="ask" aria-expanded={aberta === x.id} onClick={() => setAberta(aberta === x.id ? null : x.id)}>{x.nome}</button> · {x.participantes.map((p) => POR_ID[p]?.nome ?? p).join(", ")}
          </li>
        ))}
      </ul>
      {s && (
        <section aria-label={`Sala ${s.nome}`}>
          <h4>{s.nome}</h4>
          <ol>{s.mensagens.slice(-20).map((m, i) => <li key={`${m.em}-${i}`}><strong>{m.autor}</strong>: {m.texto} <button type="button" className="ask" onClick={() => { ideiaEmTarefa(localStorage, s.id, s.mensagens.length - Math.min(20, s.mensagens.length) + i, "dono"); recarrega(); }}>virar tarefa</button></li>)}</ol>
          <form onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; mensagem(localStorage, s.id, "dono", val(f, "t")); f.reset(); recarrega(); }} className="linha-form">
            <input name="t" placeholder="Escreva na sala" maxLength={4000} required aria-label="Mensagem" />
            <button type="submit" className="ask">Enviar</button>
          </form>
          <h5>Tarefas</h5>
          <ul>{s.tarefas.map((t) => <li key={t.id}><label><input type="checkbox" checked={t.feita} onChange={() => { concluirTarefa(localStorage, s.id, t.id); recarrega(); }} /> {t.texto} ({POR_ID[t.dono]?.nome ?? t.dono})</label></li>)}</ul>
          <form onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; tarefa(localStorage, s.id, val(f, "t"), "dono"); f.reset(); recarrega(); }} className="linha-form">
            <input name="t" placeholder="Nova tarefa" maxLength={300} required aria-label="Nova tarefa" />
            <button type="submit" className="ask">Adicionar</button>
          </form>
          <h5>Decisões</h5>
          <ul>{s.decisoes.map((d) => <li key={d.em + d.texto}>{d.texto}</li>)}</ul>
          <form onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; decisao(localStorage, s.id, val(f, "t")); f.reset(); recarrega(); }} className="linha-form">
            <input name="t" placeholder="Registrar decisão" maxLength={400} required aria-label="Registrar decisão" />
            <button type="submit" className="ask">Registrar</button>
          </form>
          <h5>Importar conversa de outra IA</h5>
          <form onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget; const n = importarConversa(localStorage, s.id, val(f, "c"), val(f, "o")); setAviso(n ? `${n} mensagens importadas como registro.` : "Nada reconhecido: use JSON [{role, content}] ou linhas “Autor: texto”."); f.reset(); recarrega(); }}>
            <input name="o" placeholder="Origem (ChatGPT, Claude, Gemini…)" maxLength={28} required aria-label="Origem da conversa" />
            <textarea name="c" rows={4} required aria-label="Conversa a importar" maxLength={200000} />
            <button type="submit" className="ask">Importar</button>
          </form>
          <div className="linha-form"><button type="button" className="ask" onClick={() => { apagarSala(localStorage, s.id); setAberta(null); recarrega(); }}>Apagar esta sala</button></div>
        </section>
      )}
    </article>
  );
}
