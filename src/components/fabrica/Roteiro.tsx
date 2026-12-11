"use client";

import { useMemo } from "react";
import { escreverSrt } from "@/lib/legendas";
import { PLATAFORMAS, TONS, avaliarRoteiro, legendasDoRoteiro, listaDeCenas, mmss, roteiroBase, roteiroParaTexto, type Plataforma, type Tom } from "@/lib/fabrica/roteiro";
import { slug } from "@/lib/fabrica/texto";
import { Bloco, BotaoCopiar, BotaoIA, Campo, baixar, numero } from "./ui";
import type { SecaoProps } from "./tipos";

const DURACOES = [15, 30, 45, 60, 90, 120, 180, 300, 600];

export default function Roteiro({ d, set, onEditarVideo, aviso }: SecaoProps<"roteiro"> & { onEditarVideo: (linhas: string[]) => void }) {
  const linhas = useMemo(() => d.texto.split("\n").map((l) => l.trim()).filter(Boolean), [d.texto]);
  const av = useMemo(() => avaliarRoteiro(linhas, d.duracao, d.plataforma), [linhas, d.duracao, d.plataforma]);
  const cenas = useMemo(() => listaDeCenas(linhas), [linhas]);
  const plat = PLATAFORMAS[d.plataforma];

  const montar = () => {
    const base = roteiroBase({ tema: d.tema, publico: d.publico, duracao: d.duracao, pontos: d.pontos.split("\n"), cta: d.cta, tom: d.tom });
    set({ texto: base.join("\n") });
  };

  return (
    <div className="fab-secao">
      <Bloco titulo="Roteiro de vídeo" ajuda="Escreva o tema e os pontos. O modelo pronto monta uma narração que cabe no tempo; troque as frases genéricas pelos seus exemplos. Com IA ligada, ela escreve a narração.">
        <div className="form">
          <Campo rotulo="Tema do vídeo" valor={d.tema} aoMudar={(v) => set({ tema: v })} max={120} dica="Ex.: como juntar a primeira reserva" largo />
          <Campo rotulo="Para quem" valor={d.publico} aoMudar={(v) => set({ publico: v })} max={120} dica="Ex.: quem ganha pouco e quer começar" />
          <label className="field">
            <span>Onde vai ser publicado</span>
            <select value={d.plataforma} onChange={(e) => set({ plataforma: e.target.value as Plataforma })}>
              {(Object.keys(PLATAFORMAS) as Plataforma[]).map((k) => (
                <option key={k} value={k}>
                  {PLATAFORMAS[k].nome}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Duração</span>
            <select value={d.duracao} onChange={(e) => set({ duracao: numero(e.target.value, 15, 900) })}>
              {DURACOES.filter((x) => x <= Math.max(plat.maxS, 90)).map((x) => (
                <option key={x} value={x}>
                  {x < 60 ? `${x} segundos` : `${x / 60} min`}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Tom</span>
            <select value={d.tom} onChange={(e) => set({ tom: e.target.value as Tom })}>
              {TONS.map((t) => (
                <option key={t} value={t}>
                  {t[0].toUpperCase() + t.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <Campo rotulo="Pedido no final" valor={d.cta} aoMudar={(v) => set({ cta: v })} max={160} dica="Ex.: Salve este vídeo e siga para mais" />
          <Campo rotulo="Pontos a cobrir (um por linha)" valor={d.pontos} aoMudar={(v) => set({ pontos: v })} area={3} max={1500} dica={"Anote cada gasto por uma semana\nSepare o que é fixo do que é variável"} />
        </div>
        <p className="note">
          Formato sugerido: {plat.formato}. Tamanho que costuma funcionar: {plat.ideal}.
        </p>
        <div className="row">
          <button type="button" className="ask" onClick={montar} disabled={d.tema.trim().length < 3}>
            Montar roteiro base
          </button>
          <BotaoIA
            tarefa="roteiro"
            rotulo="Escrever com IA"
            desligado={d.tema.trim().length < 3}
            dados={() => ({ tema: d.tema, publico: d.publico, plataforma: plat.nome, duracao: String(d.duracao), tom: d.tom, cta: d.cta, pontos: d.pontos })}
            aoTexto={(t) => set({ texto: t.split("\n").map((l) => l.replace(/^[-*•]\s+/, "").trim()).filter(Boolean).join("\n").slice(0, 8000) })}
          />
        </div>
      </Bloco>

      <Bloco titulo="Narração" ajuda="Uma frase ou duas por linha. O tempo é estimado em 2,5 palavras por segundo; leia em voz alta para confirmar.">
        <Campo rotulo="Texto que você vai falar" valor={d.texto} aoMudar={(v) => set({ texto: v })} area={10} max={8000} dica="Monte o roteiro base ou escreva aqui" />
        {linhas.length > 0 && (
          <div className={`fab-aval ${av.status}`} role="status">
            <strong>{mmss(av.segundos)}</strong> de {mmss(d.duracao)} · {av.palavras} palavras ·{" "}
            {av.status === "ok" ? "no tempo" : av.status === "curto" ? "curto para o tempo escolhido" : "passa do tempo escolhido"}
            {av.dicas.length > 0 && (
              <ul className="checks">
                {av.dicas.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Bloco>

      {cenas.length > 0 && (
        <Bloco titulo="Cenas e planos" ajuda="Sugestão de enquadramento para cada fala. Alterne rosto, gesto, imagem de apoio e texto na tela para manter o ritmo.">
          <div className="fab-tabela" role="table" aria-label="Cenas do vídeo">
            {cenas.map((c) => (
              <div key={c.n} role="row" className="fab-linha">
                <span role="cell" className="fab-tempo">
                  {mmss(c.ini)}–{mmss(c.fim)}
                </span>
                <span role="cell">{c.fala}</span>
                <span role="cell" className="note">
                  {c.plano}. Na tela: “{c.naTela}”
                </span>
              </div>
            ))}
          </div>
        </Bloco>
      )}

      {linhas.length > 0 && (
        <Bloco titulo="Levar para o vídeo">
          <div className="row">
            <button
              type="button"
              className="ask"
              onClick={() => {
                onEditarVideo(linhas.map((l) => l.replace(/^\d+\.\s*/, "")));
                aviso("");
              }}
            >
              Enviar para o editor de vídeo
            </button>
            <button type="button" className="ask" onClick={() => baixar(`${slug(d.tema)}-legendas.srt`, escreverSrt(legendasDoRoteiro(linhas)), "text/plain;charset=utf-8")}>
              Baixar legendas (.srt)
            </button>
            <button type="button" className="ask" onClick={() => baixar(`${slug(d.tema)}-roteiro.md`, roteiroParaTexto(d.tema || "Roteiro", cenas), "text/markdown;charset=utf-8")}>
              Baixar roteiro (.md)
            </button>
            <BotaoCopiar texto={linhas.join("\n")} rotulo="Copiar narração" onAviso={aviso} />
          </div>
          <p className="note">No editor, abra o vídeo gravado e toque em “Espalhar no trecho”: as falas viram legendas distribuídas pelo tempo do trecho escolhido.</p>
        </Bloco>
      )}
    </div>
  );
}
