"use client";

import { useMemo, useState } from "react";
import { ganchos, ideiasConteudo, ideiasProduto, nomes } from "@/lib/fabrica/ideias";
import { Bloco, BotaoCopiar, BotaoIA, Campo } from "./ui";
import type { SecaoProps } from "./tipos";

export default function Ideias({ d, set, irPara, mudar }: SecaoProps<"ideias">) {
  const [daIA, setDaIA] = useState("");
  const e = { tema: d.tema.trim(), publico: d.publico.trim(), rodada: d.rodada };
  const pronto = e.tema.length >= 3;
  const g = useMemo(() => (pronto ? ganchos(e, 8) : []), [pronto, e.tema, e.publico, e.rodada]); // eslint-disable-line react-hooks/exhaustive-deps
  const c = useMemo(() => (pronto ? ideiasConteudo(e, 30) : []), [pronto, e.tema, e.publico, e.rodada]); // eslint-disable-line react-hooks/exhaustive-deps
  const prod = useMemo(() => (pronto ? ideiasProduto(e) : []), [pronto, e.tema, e.publico, e.rodada]); // eslint-disable-line react-hooks/exhaustive-deps
  const nm = useMemo(() => (pronto ? nomes(e, 8) : []), [pronto, e.tema, e.publico, e.rodada]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="fab-secao">
      <Bloco titulo="Sobre o que você quer criar?" ajuda="Escreva o assunto e quem você quer ajudar. As ideias mudam a cada rodada; as que você gostar vão direto para o roteiro, o e-book ou o curso.">
        <div className="form">
          <Campo rotulo="Assunto ou nicho" valor={d.tema} aoMudar={(v) => set({ tema: v })} max={120} dica="Ex.: organização financeira, receitas fit, inglês para viagem" />
          <Campo rotulo="Quem você quer ajudar" valor={d.publico} aoMudar={(v) => set({ publico: v })} max={120} dica="Ex.: jovens adultos que começam a trabalhar" />
        </div>
        <div className="row">
          <button type="button" className="ask" onClick={() => set({ rodada: d.rodada + 1 })} disabled={!pronto}>
            Outras ideias
          </button>
          <BotaoIA tarefa="ideias" rotulo="Pedir 15 ideias à IA" desligado={!pronto} dados={() => ({ tema: d.tema, publico: d.publico })} aoTexto={setDaIA} />
        </div>
        {!pronto && <p className="note">Escreva pelo menos 3 letras no assunto para ver as ideias.</p>}
      </Bloco>

      {daIA && (
        <Bloco titulo="Ideias da IA" acoes={<BotaoCopiar texto={daIA} />}>
          <pre className="fab-texto" tabIndex={0}>{daIA}</pre>
        </Bloco>
      )}

      {pronto && (
        <>
          <Bloco titulo="Ganchos para os primeiros 3 segundos" acoes={<BotaoCopiar texto={g.join("\n")} />}>
            <ul className="fab-lista">
              {g.map((x) => (
                <li key={x}>
                  <span>{x}</span>
                  <button
                    type="button"
                    className="ask peq"
                    onClick={() => {
                      mudar("roteiro", { tema: d.tema, publico: d.publico, texto: "", pontos: "" });
                      irPara("video");
                    }}
                  >
                    Roteirizar
                  </button>
                </li>
              ))}
            </ul>
          </Bloco>

          <Bloco titulo="30 ideias de conteúdo" acoes={<BotaoCopiar texto={c.map((x) => `${x.titulo} (${x.formato}, ${x.plataforma})`).join("\n")} />}>
            <ul className="fab-lista">
              {c.map((x) => (
                <li key={x.titulo}>
                  <span>
                    {x.titulo}
                    <small>
                      {x.formato} · {x.plataforma}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="ask peq"
                    onClick={() => {
                      mudar("roteiro", { tema: x.titulo, publico: d.publico, texto: "" });
                      irPara("video");
                    }}
                  >
                    Roteirizar
                  </button>
                </li>
              ))}
            </ul>
          </Bloco>

          <Bloco titulo="Produtos que você pode criar" ajuda="Do mais simples ao mais completo. Comece pelo menor para provar que há interesse; as faixas de preço são ponto de partida para testar, não promessa.">
            <div className="fab-grade">
              {prod.map((x) => (
                <article key={x.tipo} className="fab-cartao">
                  <h4>{x.tipo}</h4>
                  <p>
                    <strong>{x.titulo}</strong>
                  </p>
                  <p className="note">{x.descricao}</p>
                  <p className="note">
                    {x.faixa} · esforço {x.esforco}
                  </p>
                  {(x.tipo === "E-book" || x.tipo === "Mini-curso" || x.tipo === "Curso completo") && (
                    <button
                      type="button"
                      className="ask peq"
                      onClick={() => {
                        if (x.tipo === "E-book") mudar("ebook", { tema: d.tema, publico: d.publico, titulo: x.titulo });
                        else mudar("curso", { tema: d.tema, publico: d.publico, nome: x.titulo });
                        irPara(x.tipo === "E-book" ? "ebook" : "curso");
                      }}
                    >
                      Montar
                    </button>
                  )}
                </article>
              ))}
            </div>
          </Bloco>

          <Bloco titulo="Nomes" ajuda="Antes de adotar um nome, procure por ele na internet, no registro de domínios e no INPI.">
            <div className="chips">
              {nm.map((x) => (
                <span key={x} className="fab-selo">
                  {x}
                </span>
              ))}
            </div>
          </Bloco>
        </>
      )}
    </div>
  );
}
