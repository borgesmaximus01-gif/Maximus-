"use client";

import { useState } from "react";
import { lerConselho } from "@/lib/conselho";
import { definirModeloGerado, modeloGerado } from "@/lib/modeloGerado";
import { gerarDeImagem } from "@/lib/geracao3d";
import { ACABAMENTOS } from "@/lib/texturas";
import { CORES, FORMAS, MAX_OBJS, LIM, NOME_COR, casa, criar, resumo, type Forma, type Obj } from "@/lib/studio";

const ROTULO: Record<Forma, string> = { cubo: "Cubo", esfera: "Esfera", cilindro: "Cilindro", cone: "Cone", toro: "Toro", plano: "Plano" };

/** Painel do Estúdio 3D: edição manual (cor, tamanho, posição) e exportação em OBJ, GLB e PNG. */
export default function Estudio({ objs, onChange, onGerar }: { objs: Obj[]; onChange: (o: Obj[]) => void; onGerar: (desc: string, manter: boolean) => Promise<string> }) {
  const [aviso, setAviso] = useState("");
  const [desc, setDesc] = useState("");
  const [manter, setManter] = useState(false);
  const [temGerado, setTemGerado] = useState(false);
  const [gerando, setGerando] = useState(false);

  async function gerar(e: React.FormEvent) {
    e.preventDefault();
    if (desc.trim().length < 3 || gerando) return;
    setGerando(true);
    setAviso("A IA está montando o modelo…");
    setAviso(await onGerar(desc, manter));
    setGerando(false);
  }
  async function deImagem(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f || gerando) return;
    setGerando(true);
    setAviso("Enviando a imagem ao nó Kaggle (TripoSR)… pode levar alguns minutos.");
    const r = await gerarDeImagem(f, lerConselho()?.chaves.kaggle ?? "");
    setGerando(false);
    if (!r.ok) return setAviso(r.motivo);
    definirModeloGerado(await r.glb.arrayBuffer());
    setAviso("Modelo GLB gerado pelo nó e mostrado no palco. Use “Baixar GLB do modelo gerado” para guardar o arquivo.");
    setTemGerado(true);
  }
  const [acab, setAcab] = useState(() => (typeof localStorage === "undefined" ? "liso" : (localStorage.getItem("maximus.acabamento.v1") ?? "liso")));
  function mudarAcabamento(id: string) {
    setAcab(id);
    try {
      localStorage.setItem("maximus.acabamento.v1", id);
    } catch {
      /* sem armazenamento: vale só agora */
    }
    window.dispatchEvent(new Event("maximus:acabamento"));
  }
  const set = (id: string, patch: Partial<Obj>) => onChange(objs.map((o) => (o.id === id ? { ...o, ...patch } : o)));

  async function exportar(fmt: "obj" | "glb" | "png") {
    if (!objs.length) return setAviso("A cena está vazia. Crie algo primeiro.");
    try {
      const { exportarCena, exportarPng } = await import("./exportarCena");
      const blob = fmt === "png" ? await exportarPng(objs) : await exportarCena(objs, fmt);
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
      <form className="ia-form" onSubmit={gerar}>
        <label htmlFor="est-ia">Pedir à IA</label>
        <div className="row">
          <input id="est-ia" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={200} placeholder="Ex.: uma mesa de jantar com quatro cadeiras" autoComplete="off" />
          <button type="submit" className="ask" disabled={gerando || desc.trim().length < 3}>
            {gerando ? "Gerando…" : "Gerar com IA"}
          </button>
        </div>
        <label className="chk">
          <input type="checkbox" checked={manter} onChange={(e) => setManter(e.target.checked)} /> Manter os objetos que já estão na cena
        </label>
      </form>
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
        <button className="ask" onClick={() => void exportar("png")}>Baixar PNG</button>
        <label className="ghost" htmlFor="est-img3d" style={{ cursor: "pointer" }}>
          Imagem → 3D (nó Kaggle)
        </label>
        {temGerado && (
          <button
            className="ghost"
            onClick={() => {
              const b = modeloGerado();
              if (!b) return;
              const url = URL.createObjectURL(new Blob([b], { type: "model/gltf-binary" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = "maximus-imagem-3d.glb";
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Baixar GLB do modelo gerado
          </button>
        )}
        <input id="est-img3d" type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => void deImagem(e)} disabled={gerando} />
      </div>
      <div className="row">
        <label htmlFor="est-acab">Acabamento (textura aberta CC0, com queda para o liso)</label>
        <select id="est-acab" value={acab} onChange={(e) => mudarAcabamento(e.target.value)}>
          {ACABAMENTOS.map((a) => (
            <option key={a.id} value={a.id}>{a.rotulo}</option>
          ))}
        </select>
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
