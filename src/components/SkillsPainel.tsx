"use client";

import { useEffect, useState } from "react";
import { carregar, salvar } from "@/lib/notasCerebro";
import { listarDocs, type Doc } from "@/lib/docs";
import { SKILLS, executarPlano, rotear, type Contexto, type Passo } from "@/lib/skills";

/** Skills nativas: mostra o que cada uma faz e se está disponível agora, e executa um pedido de verdade combinando as skills certas. */
export default function SkillsPainel() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [texto, setTexto] = useState("");
  const [passos, setPassos] = useState<Passo[] | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [, forca] = useState(0);
  useEffect(() => { void listarDocs().then(setDocs).catch(() => setDocs([])); }, []);

  const contexto = (): Contexto => ({ notas: carregar(localStorage), docs, ls: localStorage });
  const escolhidas = texto.trim() ? rotear(texto).map((e) => e.skill.nome) : [];

  async function rodar() {
    if (!texto.trim() || ocupado) return;
    setOcupado(true);
    try {
      const c = contexto();
      const r = await executarPlano(texto, c);
      if (r.notas !== c.notas) salvar(localStorage, r.notas);
      setPassos(r.passos);
      forca((n) => n + 1);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <article className="card" aria-label="Skills nativas">
      <h3>Skills nativas</h3>
      <p className="lead">Cada skill executa algo de verdade. O Maximus escolhe pelo texto do pedido e pode combinar várias. Ação no computador só vira proposta que você aprova.</p>
      <form className="add" onSubmit={(e) => { e.preventDefault(); void rodar(); }}>
        <input aria-label="Pedido para as skills" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={2000} placeholder='Ex.: quanto é 15% de 2400? / anote: ideia sobre jejum / o que anotei sobre jejum' />
        <button type="submit" disabled={ocupado || !texto.trim()}>{ocupado ? "Executando…" : "Executar"}</button>
      </form>
      {escolhidas.length > 0 && <p className="count">Skills escolhidas: {escolhidas.join(", ")}</p>}
      {texto.trim() && escolhidas.length === 0 && <p className="count">Nenhuma skill reconhece esse pedido; ele segue para a conversa normal.</p>}
      {passos && (
        <ol aria-label="Resultado das skills">
          {passos.map((p, i) => (
            <li key={i} className={p.ok ? "" : "erro"}>
              <strong>{SKILLS.find((s) => s.id === p.skill)?.nome ?? p.skill}</strong> — {p.ok ? "feito" : p.indisponivel ? "indisponível" : "não concluído"}: {p.texto}
              {p.requerAprovacao && <em> (precisa da sua aprovação no painel do computador)</em>}
            </li>
          ))}
        </ol>
      )}
      <details>
        <summary>Todas as skills ({SKILLS.length})</summary>
        <ul>
          {SKILLS.map((s) => {
            const d = s.disponivel(contexto());
            return (
              <li key={s.id}>
                <strong>{s.nome}</strong> ({s.agente}): {s.descricao} {d.ok ? "Disponível." : `Indisponível agora: ${d.causa}`}
              </li>
            );
          })}
        </ul>
      </details>
    </article>
  );
}
