"use client";

import { useEffect, useState } from "react";
import { ECOSSISTEMA, POR_ID, ACOES } from "@/lib/nucleo/agentes";
import { apagarTudo, esquecer, listar, type ItemMemoria } from "@/lib/nucleo/memoriaAgente";

/** Os 53 agentes como existem no código: ficha, permissões (livre/aprovação/negado) e a memória isolada de cada um, que o dono vê e apaga. */
export default function AgentesPainel() {
  const [aberto, setAberto] = useState<string | null>(null);
  const [mem, setMem] = useState<Record<string, ItemMemoria[]>>({});
  const recarrega = () => setMem(Object.fromEntries(ECOSSISTEMA.map((f) => [f.id, listar(localStorage, f.id)])));
  useEffect(recarrega, []);
  const total = Object.values(mem).reduce((n, l) => n + l.length, 0);
  const f = aberto ? POR_ID[aberto] : null;
  return (
    <article className="cartao-conexao">
      <header>
        <h3>Os {ECOSSISTEMA.length} agentes</h3>
        <span className="selo">{total} nota{total === 1 ? "" : "s"} em memória</span>
      </header>
      <p>Cada agente tem ferramentas, permissões e memória só dele. Ações marcadas “aprovação” só rodam com a sua autorização; “negado” nunca. Isto é a ficha no código; a qualificação (3 rodadas de 200 questões) ainda <strong>não foi executada</strong>.</p>
      <div className="tabela-rolavel">
        <table>
          <thead><tr><th>Agente</th><th>Tipo</th><th>Responde a</th><th>Memória</th></tr></thead>
          <tbody>
            {ECOSSISTEMA.map((a) => (
              <tr key={a.id}>
                <td><button type="button" className="ask" aria-expanded={aberto === a.id} onClick={() => setAberto(aberto === a.id ? null : a.id)}>{a.nome}</button></td>
                <td>{a.tipo}</td>
                <td>{a.supervisor ? POR_ID[a.supervisor]?.nome ?? a.supervisor : "você"}</td>
                <td>{mem[a.id]?.length ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {f && (
        <section aria-label={`Ficha de ${f.nome}`}>
          <h4>{f.nome} · {f.area}</h4>
          <p>{f.missao}</p>
          <ul>
            <li>Ferramentas: {f.ferramentas.join(", ") || "nenhuma"}</li>
            <li>Livre: {ACOES.filter((x) => f.permissoes[x] === "livre").join(", ") || "—"}</li>
            <li>Com a sua aprovação: {ACOES.filter((x) => f.permissoes[x] === "aprovacao").join(", ") || "—"}</li>
            <li>Negado: {ACOES.filter((x) => f.permissoes[x] === "negado").join(", ") || "—"}</li>
            <li>Honor confere: {f.criterios.join("; ")}</li>
          </ul>
          <h5>Memória própria ({mem[f.id]?.length ?? 0})</h5>
          <ul>
            {(mem[f.id] ?? []).map((n) => (
              <li key={n.t}>{n.t} <button type="button" className="ask" onClick={() => { esquecer(localStorage, f.id, n.t); recarrega(); }}>apagar</button></li>
            ))}
            {(mem[f.id] ?? []).length === 0 && <li>vazia</li>}
          </ul>
        </section>
      )}
      <div className="linha-form">
        <button type="button" className="ask" onClick={() => { apagarTudo(localStorage); recarrega(); }}>Apagar a memória de todos</button>
      </div>
    </article>
  );
}
