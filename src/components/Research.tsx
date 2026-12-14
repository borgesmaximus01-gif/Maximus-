"use client";

import { useEffect, useMemo, useState } from "react";
import { MODES } from "@/lib/modes";
import { researchPrompt, searchAll, type Hit } from "@/lib/research";
import type { ChatMsg, StoredGoal } from "@/lib/store";
import type { ModeId } from "@/lib/security";
import { EvidencePyramid } from "./charts";
import PesquisaProfunda from "./PesquisaProfunda";

type Props = {
  mode: ModeId;
  chats: Partial<Record<ModeId, ChatMsg[]>>;
  goals: StoredGoal[];
  onAsk: (mode: ModeId, text: string) => void;
  onOpenChat: (mode: ModeId) => void;
  onOpenBook: (id: string) => void;
  /** busca pedida pela linha de comando */
  auto?: { q: string; n: number };
};

const NOMES = Object.fromEntries(MODES.map((m) => [m.id, m.nome])) as Record<ModeId, string>;
const IDEIAS = ["Creatina funciona para ganho de força?", "Jejum intermitente emagrece mais?", "Quanto tempo leva para formar um hábito?", "Vale estudar em blocos curtos?"];

export default function Research({ mode, chats, goals, onAsk, onOpenChat, onOpenBook, auto }: Props) {
  const [q, setQ] = useState(auto?.q ?? "");
  useEffect(() => {
    if (auto?.n) setQ(auto.q);
  }, [auto?.n, auto?.q]);
  const [tema, setTema] = useState("");
  const hits = useMemo(() => (q.trim().length >= 2 ? searchAll(q, { chats, goals, nomes: NOMES }) : []), [q, chats, goals]);

  const open = (h: Hit) => {
    if (h.tipo === "biblioteca") onOpenBook(h.id);
    else if (h.tipo === "conversa") onOpenChat(h.modo);
  };

  return (
    <div className="panel research" role="tabpanel">
      <p className="lead">Procure no que você já tem aqui ou peça um dossiê estruturado. A busca é local: nada sai do seu navegador.</p>

      <PesquisaProfunda />

      <h3 className="sec">Buscar no MAXIMUS</h3>
      <input type="search" className="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ex.: sono, proteína, hábito, meta…" aria-label="Buscar em biblioteca, conversas e metas" maxLength={80} />
      {q.trim().length >= 2 && (
        <>
          <p className="count" role="status" aria-live="polite">{hits.length} {hits.length === 1 ? "resultado" : "resultados"}</p>
          {hits.length === 0 ? (
            <p className="empty">Nada encontrado. Que tal pedir um dossiê sobre isso?</p>
          ) : (
            <ul className="hits">
              {hits.map((h, i) => (
                <li key={`${h.tipo}-${i}`}>
                  <button onClick={() => open(h)} disabled={h.tipo === "meta"}>
                    <span className={`tipo ${h.tipo}`}>{h.tipo}</span>
                    <strong>{h.titulo}</strong>
                    <small>{h.trecho}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}

      <h3 className="sec">Dossiê de pesquisa</h3>
      <p className="lead">
        O MAXIMUS reformula a pergunta, separa o que é bem estabelecido do que é incerto, diz o nível de confiança e o que checar na fonte. Ele não navega na internet.
      </p>
      <form
        className="dossie"
        onSubmit={(e) => {
          e.preventDefault();
          if (tema.trim().length < 3) return;
          onAsk(mode, researchPrompt(tema));
          setTema("");
        }}
      >
        <label className="field">
          <span>Sua pergunta</span>
          <textarea value={tema} onChange={(e) => setTema(e.target.value)} rows={3} maxLength={400} placeholder="Ex.: Treinar em jejum queima mais gordura?" />
        </label>
        <button type="submit" className="ask" disabled={tema.trim().length < 3}>
          Gerar dossiê no modo {NOMES[mode]}
        </button>
      </form>
      <div className="ideas-row" aria-label="Ideias de pergunta">
        {IDEIAS.map((x) => (
          <button key={x} onClick={() => setTema(x)}>{x}</button>
        ))}
      </div>

      <h3 className="sec">Como julgar uma evidência</h3>
      <EvidencePyramid />
      <ul className="checks">
        <li>Qual foi o tamanho do efeito, e não só se ele existe?</li>
        <li>Quantas pessoas, por quanto tempo, e foi replicado?</li>
        <li>Quem financiou e quem ganha se você acreditar?</li>
        <li>Serve para alguém como você (idade, nível, contexto)?</li>
      </ul>
    </div>
  );
}
