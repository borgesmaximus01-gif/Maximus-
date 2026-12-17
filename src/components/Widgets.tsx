"use client";

import { useEffect, useMemo, useState } from "react";
import { atrasadas, doDia } from "@/lib/agenda";
import type { State } from "@/lib/store";
import { lerCredMotor, modelosLocaisConhecidos, saudeMotor } from "@/lib/motorLocal";
import { lerMetricas, type Metricas } from "@/lib/nucleo/metricas";
import { INVENTARIO } from "@/lib/nucleo/modelos";
import { PROVEDORES } from "@/lib/cerebroia";
import { chaveMetrica } from "@/lib/nucleo/metricas";
import { listar } from "@/lib/nucleo/memoriaAgente";
import { ECOSSISTEMA } from "@/lib/nucleo/agentes";
import { salas } from "@/lib/cowork";
import RotinasPainel from "./RotinasPainel";

const ATALHOS: { id: string; nome: string }[] = [
  { id: "max", nome: "Max" }, { id: "invictus", nome: "Invictus" }, { id: "prime", nome: "Prime" }, { id: "honor", nome: "Honor" },
  { id: "sentinela", nome: "Sentinela" }, { id: "concordia", nome: "Concórdia" }, { id: "rocky", nome: "Rocky" }, { id: "logos", nome: "Logos" },
];

/** Widgets do painel inicial. Cada número vem de dados reais deste aparelho; sem dado, o widget diz "sem medição" ou "indisponível". */
export default function Widgets({ state, hojeIso, onAgente, onAbrir }: { state: State; hojeIso: string; onAgente: (id: string) => void; onAbrir: (tab: "conexoes" | "chat") => void }) {
  const [m, setM] = useState<Metricas>({});
  const [motor, setMotor] = useState<"carregando" | "ausente" | "ligado" | "indisponivel">("carregando");
  const [locais, setLocais] = useState(0);
  const [notas, setNotas] = useState(0);
  const [nSalas, setNSalas] = useState(0);
  useEffect(() => {
    setM(lerMetricas());
    setLocais(modelosLocaisConhecidos().length);
    setNotas(ECOSSISTEMA.reduce((n, f) => n + listar(localStorage, f.id).length, 0));
    setNSalas(salas(localStorage).length);
    const c = lerCredMotor();
    if (!c) return setMotor("ausente");
    let vivo = true;
    saudeMotor(c).then(() => vivo && setMotor("ligado")).catch(() => vivo && setMotor("indisponivel"));
    return () => { vivo = false; };
  }, []);
  const hoje = useMemo(() => doDia(state, hojeIso).filter((t) => !t.feito), [state, hojeIso]);
  const atras = useMemo(() => atrasadas(state, hojeIso).length, [state, hojeIso]);
  const medidos = INVENTARIO.filter((p) => (m[chaveMetrica(PROVEDORES[p.prov].base, p.id)]?.n ?? 0) > 0).length;
  const stats = Object.values(m);
  const chamadas = stats.reduce((n, s) => n + s.n, 0);
  const okN = stats.reduce((n, s) => n + s.ok, 0);
  const latPond = okN ? stats.reduce((n, s) => n + s.lat * s.ok, 0) / okN : 0;
  return (
    <section className="widgets" aria-label="Painel inicial">
      <article className="widget" aria-label="Tarefas de hoje">
        <h3>Hoje</h3>
        <p><b>{hoje.length}</b> pendente{hoje.length === 1 ? "" : "s"}{atras ? ` · ${atras} atrasada${atras === 1 ? "" : "s"}` : ""}</p>
        <ul>{hoje.slice(0, 3).map((t) => <li key={t.id}>{t.hora ? `${t.hora} · ` : ""}{t.texto}</li>)}{!hoje.length && <li>Nada pendente hoje.</li>}</ul>
      </article>
      <article className="widget" aria-label="Estado do ecossistema">
        <h3>Ecossistema</h3>
        <p>Modelos medidos: <b>{medidos}</b> de {INVENTARIO.length}</p>
        <p>Motor local: <b>{motor === "ligado" ? "conectado" : motor === "ausente" ? "não pareado" : motor === "indisponivel" ? "indisponível" : "verificando…"}</b>{locais ? ` · ${locais} modelo(s) local(is)` : ""}</p>
        <p>{ECOSSISTEMA.length} agentes · {notas} nota(s) de memória · {nSalas} sala(s)</p>
        <button type="button" className="ask" onClick={() => onAbrir("conexoes")}>Abrir Conexões</button>
      </article>
      <article className="widget" aria-label="Métricas medidas">
        <h3>Métricas</h3>
        {chamadas ? (
          <>
            <p>Chamadas reais registradas: <b>{chamadas}</b></p>
            <p>Sucesso: <b>{Math.round((okN / chamadas) * 100)}%</b> · latência média: <b>{latPond ? `${(latPond / 1000).toFixed(1)} s` : "—"}</b></p>
          </>
        ) : (
          <p>Sem medições ainda. Elas aparecem quando você conversa com modelos ou usa “Testar os modelos”.</p>
        )}
      </article>
      <article className="widget" aria-label="Atalhos de agentes">
        <h3>Agentes</h3>
        <div className="atalhos">
          {ATALHOS.map((a) => <button key={a.id} type="button" className="ask" onClick={() => { onAgente(a.id); onAbrir("chat"); }}>{a.nome}</button>)}
        </div>
      </article>
      <RotinasPainel />
    </section>
  );
}
