"use client";

import { useState } from "react";
import { CORES, FORMAS, MAX_OBJS, LIM, NOME_COR, casa, criar, resumo, type Forma, type Obj } from "@/lib/studio";

const ROTULO: Record<Forma, string> = { cubo: "Cubo", esfera: "Esfera", cilindro: "Cilindro", cone: "Cone", toro: "Toro", plano: "Plano" };

/** Painel do Estúdio 3D: edição manual (cor, tamanho, posição) e exportação em OBJ e GLB. */
export default function Estudio({ objs, onChange }: { objs: Obj[]; onChange: (o: Obj[]) => void }) {
  const [aviso, setAviso] = useState("");
  const set = (id: string, patch: Partial<Obj>) => onChange(objs.map((o) => (o.id === id ? { ...o, ...patch } : o)));

  async function exportar(fmt: "obj" | "glb") {
    if (!objs.length) return setAviso("A cena está vazia. Crie algo primeiro.");
    try {
      const { exportarCena } = await import("./exportarCena");
      const blob = await exportarCena(objs, fmt);
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `maximus-cena.${fmt}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setAviso(`Arquivo .${fmt} baixado.`);
    } catch {
      setAviso("Não consegui exportar esta cena.");
    }
  }

  return (
    <div className="panel" role="tabpanel">
      <p className="lead">
        Escreva na barra de comando: <b>“crie um cubo vermelho grande à direita”</b>, “pinte a esfera de azul”, “mova o cubo para a esquerda”, “aumente o cone”, “apague tudo”, “monte uma casa”. A cena aparece no palco ao lado e fica salva no navegador.
      </p>
      <div className="row">
        {FORMAS.map((f) => (
          <button key={f} className="ghost" disabled={objs.length >= MAX_OBJS} onClick={() => onChange(criar(objs, { forma: f, cor: f === "plano" ? CORES.verde : undefined }))}>
            + {ROTULO[f]}
          </button>
        ))}
      </div>
      <div className="row">
        <button className="ghost" onClick={() => onChange(casa())}>Exemplo: casa</button>
        <button className="ghost" disabled={!objs.length} onClick={() => onChange([])}>Limpar</button>
        <button className="ask" onClick={() => void exportar("glb")}>Baixar GLB</button>
        <button className="ask" onClick={() => void exportar("obj")}>Baixar OBJ</button>
      </div>
      {aviso && <p className="note" role="status">{aviso}</p>}

      <h3 className="sec">
        Objetos <small>{resumo(objs)}</small>
      </h3>
      {objs.length === 0 ? (
        <p className="empty">Cena vazia. Escreva um comando ou use os botões acima.</p>
      ) : (
        <ul className="ledger objs">
          {objs.map((o, i) => (
            <li key={o.id}>
              <div className="obj-row">
                <input type="color" value={o.cor} onChange={(e) => set(o.id, { cor: e.target.value })} aria-label={`Cor de ${ROTULO[o.forma]} ${i + 1}`} />
                <strong>
                  {ROTULO[o.forma]} {i + 1}
                  {NOME_COR(o.cor) ? <small> · {NOME_COR(o.cor)}</small> : null}
                </strong>
                <button className="rm" aria-label={`Apagar ${ROTULO[o.forma]} ${i + 1}`} onClick={() => onChange(objs.filter((x) => x.id !== o.id))}>
                  ×
                </button>
              </div>
              <div className="obj-ctl">
                <label>
                  <span>Tamanho</span>
                  <input type="range" min={LIM.escMin} max={LIM.escMax} step={0.1} value={o.esc} onChange={(e) => set(o.id, { esc: Number(e.target.value) })} aria-label={`Tamanho de ${ROTULO[o.forma]} ${i + 1}`} />
                </label>
                {(["X", "Y", "Z"] as const).map((eixo, k) => (
                  <label key={eixo}>
                    <span>{eixo}</span>
                    <input
                      type="range"
                      min={-LIM.pos}
                      max={LIM.pos}
                      step={0.1}
                      value={o.pos[k]}
                      onChange={(e) => set(o.id, { pos: o.pos.map((v, j) => (j === k ? Number(e.target.value) : v)) as Obj["pos"] })}
                      aria-label={`Posição ${eixo} de ${ROTULO[o.forma]} ${i + 1}`}
                    />
                  </label>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
