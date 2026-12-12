"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apagarProjeto, carregarProjeto, lerProjeto, projetoDoArquivo, projetoParaArquivo, projetoVazio, salvarProjeto, type Projeto } from "@/lib/fabrica/projeto";
import { resumoParaIA } from "@/lib/estudo/analise";
import { baixar, ReferenciasContext } from "./fabrica/ui";
import { NOME_SECAO, SECOES, type ChaveProjeto, type Secao } from "./fabrica/tipos";
import Ideias from "./fabrica/Ideias";
import Canais from "./fabrica/Canais";
import Estudo from "./fabrica/Estudo";
import Roteiro from "./fabrica/Roteiro";
import Producao from "./fabrica/Producao";
import Ebook from "./fabrica/Ebook";
import Curso from "./fabrica/Curso";
import Marketing from "./fabrica/Marketing";
import Vendas from "./fabrica/Vendas";

/**
 * Fábrica do Império: onde ideias viram vídeo, e-book, curso, campanha e venda.
 * Funciona sem IA, com modelos prontos; com o Conselho de IAs configurado, cada ferramenta ganha um botão que escreve com os seus modelos.
 * O projeto fica só neste navegador.
 */
export default function Fabrica({ onEditarVideo, secao, onSecao }: { onEditarVideo: (linhas: string[]) => void; secao: Secao; onSecao: (s: Secao) => void }) {
  const setSecao = onSecao;
  const [p, setP] = useState<Projeto>(projetoVazio);
  const [pronto, setPronto] = useState(false);
  const [msg, setMsg] = useState("");
  const [erroSalvar, setErroSalvar] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const arquivo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setP(carregarProjeto());
    setPronto(true);
  }, []);

  // salva pouco depois da última mudança
  useEffect(() => {
    if (!pronto) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const r = salvarProjeto(p);
      setErroSalvar(r === "ok" ? "" : r === "grande" ? "O projeto ficou grande demais para guardar no navegador. Exporte o que já terminou e apague capítulos ou textos antigos." : "O navegador não deixou guardar o projeto (armazenamento cheio ou bloqueado). Baixe o arquivo do projeto para não perder o trabalho.");
    }, 500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [p, pronto]);

  const mudar = <C extends ChaveProjeto>(c: C, parte: Partial<Projeto[C]>) => setP((x) => ({ ...x, [c]: { ...x[c], ...parte } }));
  const aviso = (m: string) => setMsg(m);
  const referencias = useMemo(() => (p.estudos.usar ? resumoParaIA(p.estudos.lista) : ""), [p.estudos]);
  const comum = { irPara: setSecao, aviso, projeto: p, mudar };

  return (
    <ReferenciasContext.Provider value={referencias}>
    <div className="panel fabrica">
      <p className="lead">Da ideia ao produto à venda: vídeo, e-book, curso, campanha e funil. Tudo começa com modelos prontos e, com o Conselho de IAs ligado, os seus modelos escrevem por cima. O trabalho fica neste navegador.</p>
      <div className="seg-btns" role="group" aria-label="Ferramentas da Fábrica">
        {SECOES.map((s) => (
          <button key={s} type="button" className={secao === s ? "on" : ""} aria-pressed={secao === s} onClick={() => setSecao(s)}>
            {NOME_SECAO[s]}
          </button>
        ))}
      </div>
      {msg && (
        <p className="note" role="status">
          {msg}
        </p>
      )}
      {erroSalvar && (
        <p className="note erro" role="alert">
          {erroSalvar}
        </p>
      )}

      {secao === "ideias" && <Ideias d={p.ideias} set={(x) => mudar("ideias", x)} {...comum} />}
      {secao === "estudos" && <Estudo d={p.estudos} set={(x) => mudar("estudos", x)} {...comum} />}
      {secao === "canais" && <Canais d={p.canais} set={(x) => mudar("canais", x)} {...comum} />}
      {secao === "video" && <Roteiro d={p.roteiro} set={(x) => mudar("roteiro", x)} onEditarVideo={onEditarVideo} {...comum} />}
      {secao === "producao" && <Producao d={p.producao} set={(x) => mudar("producao", x)} {...comum} />}
      {secao === "ebook" && <Ebook d={p.ebook} set={(x) => mudar("ebook", x)} {...comum} />}
      {secao === "curso" && <Curso d={p.curso} set={(x) => mudar("curso", x)} {...comum} />}
      {secao === "marketing" && <Marketing d={p.marketing} set={(x) => mudar("marketing", x)} {...comum} />}
      {secao === "vendas" && <Vendas d={p.vendas} set={(x) => mudar("vendas", x)} {...comum} />}

      <section className="fab-bloco" aria-label="Projeto">
        <header>
          <h3>Projeto</h3>
        </header>
        <p className="note">Tudo o que você escreve aqui é guardado só neste navegador. Baixe o arquivo do projeto para ter uma cópia ou levar a outro aparelho. Ele não inclui chaves de IA.</p>
        <div className="row">
          <button type="button" className="ask" onClick={() => baixar("maximus-fabrica.json", projetoParaArquivo(p), "application/json")}>
            Baixar projeto
          </button>
          <label className="ask arquivo">
            Abrir projeto
            <input
              ref={arquivo}
              type="file"
              accept="application/json,.json"
              className="sr"
              aria-label="Abrir arquivo de projeto da Fábrica"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (!f) return;
                if (f.size > 900_000) return setMsg("Arquivo grande demais para um projeto da Fábrica.");
                const novo = projetoDoArquivo(await f.text());
                if (!novo) return setMsg("Esse arquivo não é um projeto da Fábrica.");
                setP(lerProjeto(novo));
                setMsg("Projeto aberto. O que estava na tela foi substituído.");
              }}
            />
          </label>
          <button
            type="button"
            className="ask"
            onClick={() => {
              if (!window.confirm("Apagar todo o projeto da Fábrica deste navegador? Baixe o arquivo antes se quiser guardar.")) return;
              apagarProjeto();
              setP(projetoVazio());
              setMsg("Projeto apagado.");
            }}
          >
            Apagar tudo
          </button>
        </div>
      </section>
    </div>
    </ReferenciasContext.Provider>
  );
}
