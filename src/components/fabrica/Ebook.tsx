"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CAP_TEXTO_MAX, desenharCapa, ebookParaEpub, ebookParaHtml, ebookParaMarkdown, esqueleto, estatisticas, estruturaEbook, nomeDoArquivo, pendentes, type Capitulo, type Ebook as TEbook } from "@/lib/fabrica/ebook";
import { Bloco, BotaoIA, Campo, baixar, numero } from "./ui";
import type { SecaoProps } from "./tipos";

export default function Ebook({ d, set, aviso }: SecaoProps<"ebook">) {
  const [refazer, setRefazer] = useState(false);
  const capa = useRef<HTMLCanvasElement>(null);
  const livro: TEbook = d;
  const est = useMemo(() => estatisticas(livro), [d.capitulos]); // eslint-disable-line react-hooks/exhaustive-deps
  const faltam = pendentes(livro);
  const temTrabalho = d.capitulos.some((c) => c.texto.trim() && c.texto.trim() !== esqueleto(c, d.tema).trim());

  useEffect(() => {
    const c = capa.current;
    const g = c?.getContext("2d");
    if (c && g && d.titulo.trim()) desenharCapa(g, { titulo: d.titulo, subtitulo: d.subtitulo, autor: d.autor }, c.width, c.height);
  }, [d.titulo, d.subtitulo, d.autor, d.capitulos.length > 0]);

  const montar = (titulos?: string[]) => {
    if (temTrabalho && !refazer) {
      setRefazer(true);
      return aviso("Isso troca todos os capítulos e apaga os textos que você escreveu. Toque de novo em “Confirmar” para continuar.");
    }
    setRefazer(false);
    const caps = estruturaEbook({ tema: d.tema || d.titulo, publico: d.publico, capitulos: d.numero, titulos });
    set({ capitulos: caps });
    aviso(`${caps.length} capítulos montados. Escreva em cada um, ou peça à IA.`);
  };
  const mudarCap = (i: number, p: Partial<Capitulo>) => set({ capitulos: d.capitulos.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const mover = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= d.capitulos.length) return;
    const l = [...d.capitulos];
    [l[i], l[j]] = [l[j], l[i]];
    set({ capitulos: l });
  };
  const salvarCapa = () => capa.current?.toBlob((b) => b && baixar(nomeDoArquivo(livro, "png"), b, "image/png"), "image/png");

  return (
    <div className="fab-secao">
      <Bloco titulo="Seu e-book" ajuda="Defina o assunto e quem vai ler. Os capítulos já saem com um roteiro de escrita (abertura, o que saber, prática, exercício e resumo).">
        <div className="form">
          <Campo rotulo="Título" valor={d.titulo} aoMudar={(v) => set({ titulo: v })} max={160} largo />
          <Campo rotulo="Subtítulo" valor={d.subtitulo} aoMudar={(v) => set({ subtitulo: v })} max={200} largo />
          <Campo rotulo="Assunto" valor={d.tema} aoMudar={(v) => set({ tema: v })} max={120} />
          <Campo rotulo="Para quem" valor={d.publico} aoMudar={(v) => set({ publico: v })} max={120} />
          <Campo rotulo="O que o leitor consegue fazer no fim" valor={d.promessa} aoMudar={(v) => set({ promessa: v })} max={200} dica="Algo que depende dele, não um ganho garantido" />
          <Campo rotulo="Autor" valor={d.autor} aoMudar={(v) => set({ autor: v })} max={80} />
          <Campo rotulo="Número de capítulos" tipo="number" min={3} max={20} valor={d.numero} aoMudar={(v) => set({ numero: Math.round(numero(v, 3, 20)) })} />
        </div>
        <div className="row">
          <button type="button" className="ask" onClick={() => montar()} disabled={!(d.tema || d.titulo).trim()}>
            {refazer ? "Confirmar: refazer capítulos" : d.capitulos.length ? "Refazer estrutura" : "Montar estrutura"}
          </button>
          {refazer && (
            <button type="button" className="ask" onClick={() => setRefazer(false)}>
              Manter o que escrevi
            </button>
          )}
          <BotaoIA
            tarefa="titulos"
            rotulo="Sugerir capítulos com IA"
            desligado={!(d.tema || d.titulo).trim()}
            dados={() => ({ tema: d.tema || d.titulo, publico: d.publico, promessa: d.promessa, n: String(d.numero) })}
            aoTexto={(t) => {
              const titulos = t.split("\n").map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim()).filter(Boolean).slice(0, 20);
              if (titulos.length < 3) return aviso("A IA devolveu poucos títulos. Tente de novo.");
              if (temTrabalho) return aviso("Você já escreveu capítulos. Toque em “Refazer estrutura” antes de trocar os títulos.");
              set({ numero: titulos.length, capitulos: titulos.map((titulo) => ({ titulo, resumo: "", texto: esqueleto({ titulo, resumo: "" }, d.tema) })) });
              aviso(`${titulos.length} capítulos criados com os títulos da IA.`);
            }}
          />
        </div>
      </Bloco>

      {d.capitulos.length > 0 && (
        <Bloco
          titulo="Capítulos"
          ajuda={`${d.capitulos.length} capítulos · ${est.palavras} palavras · cerca de ${est.paginas} páginas · ${est.minutosDeLeitura} min de leitura. ${faltam ? `${faltam} ainda sem texto seu.` : "Todos escritos."}`}
          acoes={
            <button type="button" className="ask peq" onClick={() => set({ capitulos: [...d.capitulos, { titulo: "Novo capítulo", resumo: "", texto: esqueleto({ titulo: "Novo capítulo", resumo: "" }, d.tema) }].slice(0, 20) })} disabled={d.capitulos.length >= 20}>
              Adicionar capítulo
            </button>
          }
        >
          {d.capitulos.map((c, i) => (
            <details key={i} className="fab-cap">
              <summary>
                {i + 1}. {c.titulo || "Sem título"}
              </summary>
              <div className="form">
                <Campo rotulo="Título do capítulo" valor={c.titulo} aoMudar={(v) => mudarCap(i, { titulo: v })} max={160} largo />
                <Campo rotulo="Texto (Markdown simples: ## subtítulo, - lista)" valor={c.texto} aoMudar={(v) => mudarCap(i, { texto: v })} area={14} max={CAP_TEXTO_MAX} />
              </div>
              <div className="row">
                <BotaoIA
                  tarefa="capitulo"
                  rotulo={c.texto.trim() === esqueleto(c, d.tema).trim() ? "Escrever este capítulo com IA" : "Melhorar com IA"}
                  dados={() => ({ capitulo: c.titulo, titulo: d.titulo, publico: d.publico, objetivo: c.resumo, contexto: d.capitulos.map((x, j) => `${j + 1}. ${x.titulo}`).join("; "), texto: c.texto.trim() === esqueleto(c, d.tema).trim() ? "" : c.texto })}
                  aoTexto={(t) => mudarCap(i, { texto: t.slice(0, CAP_TEXTO_MAX) })}
                />
                <button type="button" className="ask peq" onClick={() => mover(i, -1)} disabled={i === 0} aria-label={`Subir o capítulo ${i + 1}`}>
                  Subir
                </button>
                <button type="button" className="ask peq" onClick={() => mover(i, 1)} disabled={i === d.capitulos.length - 1} aria-label={`Descer o capítulo ${i + 1}`}>
                  Descer
                </button>
                <button type="button" className="ask peq" onClick={() => set({ capitulos: d.capitulos.filter((_, j) => j !== i) })} aria-label={`Remover o capítulo ${i + 1}`}>
                  Remover
                </button>
              </div>
            </details>
          ))}
        </Bloco>
      )}

      {d.capitulos.length > 0 && d.titulo.trim() && (
        <Bloco titulo="Publicar" ajuda="O EPUB abre em leitores e na loja da Amazon (Kindle Direct Publishing). O HTML você abre no navegador e salva como PDF em Imprimir. Antes de vender, confira se todos os capítulos têm o seu texto.">
          <div className="row">
            <button type="button" className="ask" onClick={() => baixar(nomeDoArquivo(livro, "epub"), ebookParaEpub(livro, { id: `urn:uuid:${crypto.randomUUID()}`, data: new Date().toISOString().replace(/\.\d+Z$/, "Z") }), "application/epub+zip")}>
              Baixar EPUB
            </button>
            <button type="button" className="ask" onClick={() => baixar(nomeDoArquivo(livro, "html"), ebookParaHtml(livro), "text/html;charset=utf-8")}>
              Baixar HTML (para PDF)
            </button>
            <button type="button" className="ask" onClick={() => baixar(nomeDoArquivo(livro, "md"), ebookParaMarkdown(livro), "text/markdown;charset=utf-8")}>
              Baixar Markdown
            </button>
            <button type="button" className="ask" onClick={salvarCapa}>
              Baixar capa (PNG)
            </button>
          </div>
          <canvas ref={capa} width={1600} height={2400} className="fab-capa" role="img" aria-label={`Capa de ${d.titulo}`} />
        </Bloco>
      )}
    </div>
  );
}
