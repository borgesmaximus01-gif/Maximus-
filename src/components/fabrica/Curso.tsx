"use client";

import { useMemo, useState } from "react";
import { checklistLancamento, cursoParaHtml, documentoHtml, cursoParaMarkdown, estruturaCurso, horas, minutosTotais, paginaDeVendas, totalDeAulas, type Aula, type Curso as TCurso, type Modulo } from "@/lib/fabrica/curso";
import { checarHonestidade, notaDeHonestidade } from "@/lib/fabrica/marketing";
import { slug } from "@/lib/fabrica/texto";
import { Bloco, BotaoCopiar, BotaoIA, Campo, baixar, numero } from "./ui";
import type { SecaoProps } from "./tipos";

const FORMATOS: Aula["formato"][] = ["vídeo", "leitura", "prática"];

export default function Curso({ d, set, aviso, mudar, irPara }: SecaoProps<"curso">) {
  const [refazer, setRefazer] = useState(false);
  const curso: TCurso = d;
  const checklist = useMemo(() => checklistLancamento(), []);
  const alertas = useMemo(() => checarHonestidade(d.pagina), [d.pagina]);
  const temTrabalho = d.modulos.some((m) => m.aulas.some((a) => a.roteiro?.trim()));

  const montar = () => {
    if (temTrabalho && !refazer) {
      setRefazer(true);
      return aviso("Isso troca os módulos e apaga os roteiros de aula que você escreveu. Toque em “Confirmar” para continuar.");
    }
    setRefazer(false);
    set({ modulos: estruturaCurso({ tema: d.tema || d.nome, publico: d.publico, resultado: d.resultado, modulos: d.numeroModulos, aulasPorModulo: d.aulasPorModulo }), feitos: [] });
    aviso("Módulos montados. Ajuste os títulos e escreva o roteiro de cada aula, ou peça à IA.");
  };
  const mudarMod = (i: number, p: Partial<Modulo>) => set({ modulos: d.modulos.map((m, j) => (j === i ? { ...m, ...p } : m)) });
  const mudarAula = (i: number, k: number, p: Partial<Aula>) => mudarMod(i, { aulas: d.modulos[i].aulas.map((a, j) => (j === k ? { ...a, ...p } : a)) });

  return (
    <div className="fab-secao">
      <Bloco titulo="Seu curso" ajuda="Dê o tema, o público e o que o aluno vai conseguir fazer. Os módulos saem na ordem de ensino: ponto de partida, fundamentos, método, prática e projeto final.">
        <div className="form">
          <Campo rotulo="Nome do curso" valor={d.nome} aoMudar={(v) => set({ nome: v })} max={160} largo />
          <Campo rotulo="Assunto" valor={d.tema} aoMudar={(v) => set({ tema: v })} max={120} />
          <Campo rotulo="Para quem" valor={d.publico} aoMudar={(v) => set({ publico: v })} max={120} />
          <Campo rotulo="O que o aluno vai conseguir fazer" valor={d.resultado} aoMudar={(v) => set({ resultado: v })} max={200} dica="Ex.: montar o próprio orçamento mensal" largo />
          <Campo rotulo="Seu nome" valor={d.autor} aoMudar={(v) => set({ autor: v })} max={80} />
          <Campo rotulo="Preço (R$)" tipo="number" min={0} max={100000} passo={1} valor={d.preco} aoMudar={(v) => set({ preco: numero(v, 0, 100000) })} />
          <Campo rotulo="Módulos" tipo="number" min={2} max={10} valor={d.numeroModulos} aoMudar={(v) => set({ numeroModulos: Math.round(numero(v, 2, 10)) })} />
          <Campo rotulo="Aulas por módulo" tipo="number" min={2} max={8} valor={d.aulasPorModulo} aoMudar={(v) => set({ aulasPorModulo: Math.round(numero(v, 2, 8)) })} />
          <Campo rotulo="Dias de reembolso (mínimo 7)" tipo="number" min={7} max={90} valor={d.garantiaDias} aoMudar={(v) => set({ garantiaDias: Math.round(numero(v, 7, 90)) })} />
        </div>
        <div className="row">
          <button type="button" className="ask" onClick={montar} disabled={!(d.tema || d.nome).trim()}>
            {refazer ? "Confirmar: refazer módulos" : d.modulos.length ? "Refazer módulos" : "Montar módulos"}
          </button>
          {refazer && (
            <button type="button" className="ask" onClick={() => setRefazer(false)}>
              Manter o que escrevi
            </button>
          )}
        </div>
      </Bloco>

      {d.modulos.length > 0 && (
        <Bloco
          titulo="Módulos e aulas"
          ajuda={`${d.modulos.length} módulos · ${totalDeAulas(curso)} aulas · ${horas(minutosTotais(curso))} de conteúdo.`}
          acoes={
            <>
              <button type="button" className="ask peq" onClick={() => baixar(`${slug(d.nome || d.tema)}-curso.md`, cursoParaMarkdown(curso), "text/markdown;charset=utf-8")}>
                Baixar plano (.md)
              </button>
              <button type="button" className="ask peq" onClick={() => baixar(`${slug(d.nome || d.tema)}-curso.html`, cursoParaHtml(curso, false), "text/html;charset=utf-8")}>
                Baixar plano (HTML)
              </button>
            </>
          }
        >
          {d.modulos.map((m, i) => (
            <details key={i} className="fab-cap">
              <summary>{m.titulo}</summary>
              <div className="form">
                <Campo rotulo="Título do módulo" valor={m.titulo} aoMudar={(v) => mudarMod(i, { titulo: v })} max={200} largo />
                <Campo rotulo="Objetivo" valor={m.objetivo} aoMudar={(v) => mudarMod(i, { objetivo: v })} max={300} largo />
                <Campo rotulo="Entrega do aluno" valor={m.entrega} aoMudar={(v) => mudarMod(i, { entrega: v })} max={300} largo />
              </div>
              {m.aulas.map((a, k) => (
                <div key={k} className="fab-aula">
                  <div className="form">
                    <Campo rotulo={`Aula ${k + 1}`} valor={a.titulo} aoMudar={(v) => mudarAula(i, k, { titulo: v })} max={160} />
                    <label className="field">
                      <span>Formato</span>
                      <select value={a.formato} onChange={(e) => mudarAula(i, k, { formato: e.target.value as Aula["formato"] })}>
                        {FORMATOS.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    </label>
                    <Campo rotulo="Minutos" tipo="number" min={1} max={240} valor={a.minutos} aoMudar={(v) => mudarAula(i, k, { minutos: Math.round(numero(v, 1, 240)) })} />
                    <Campo rotulo="Roteiro da aula (o que você vai falar)" valor={a.roteiro ?? ""} aoMudar={(v) => mudarAula(i, k, { roteiro: v })} area={5} max={6000} />
                  </div>
                  <div className="row">
                    <BotaoIA
                      tarefa="aula"
                      rotulo="Escrever roteiro com IA"
                      dados={() => ({ aula: a.titulo, modulo: m.titulo, curso: d.nome || d.tema, publico: d.publico, minutos: String(a.minutos), objetivo: a.objetivo })}
                      aoTexto={(t) => mudarAula(i, k, { roteiro: t.slice(0, 6000) })}
                    />
                    {a.roteiro?.trim() && (
                      <button
                        type="button"
                        className="ask peq"
                        onClick={() => {
                          mudar("roteiro", { tema: a.titulo, publico: d.publico, texto: (a.roteiro ?? "").split("\n").map((l) => l.trim()).filter(Boolean).join("\n").slice(0, 8000), duracao: Math.min(600, Math.max(15, a.minutos * 60)) });
                          irPara("video");
                        }}
                      >
                        Gravar como vídeo
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </details>
          ))}
        </Bloco>
      )}

      {d.modulos.length > 0 && (
        <Bloco
          titulo="Página de vendas"
          ajuda="Sem promessa de ganho nem de resultado garantido: descreve o que o aluno recebe e como a compra é protegida. Preencha o que estiver entre os campos e escreva só o que é verdade."
          acoes={
            <>
              <button type="button" className="ask peq" onClick={() => set({ pagina: paginaDeVendas(curso) })}>
                {d.pagina ? "Refazer a partir do curso" : "Gerar página"}
              </button>
              <BotaoCopiar texto={d.pagina} onAviso={aviso} />
            </>
          }
        >
          <Campo rotulo="Texto da página (Markdown simples)" valor={d.pagina} aoMudar={(v) => set({ pagina: v })} area={16} max={14000} />
          <div className="row">
            <BotaoIA tarefa="pagina" rotulo="Melhorar com IA" desligado={!d.pagina.trim()} dados={() => ({ texto: d.pagina })} aoTexto={(t) => set({ pagina: t.slice(0, 14000) })} />
            <button type="button" className="ask peq" disabled={!d.pagina.trim()} onClick={() => baixar(`${slug(d.nome || d.tema)}-vendas.html`, documentoHtml(d.nome || "Página de vendas", d.pagina), "text/html;charset=utf-8")}>
              Baixar página (HTML)
            </button>
          </div>
          {d.pagina.trim() && (
            <div className={`fab-aval ${alertas.some((a) => a.nivel === "grave") ? "longo" : alertas.length ? "curto" : "ok"}`} role="status">
              <strong>Honestidade: {notaDeHonestidade(alertas)}/100</strong>
              {alertas.length === 0 ? " Nenhum exagero encontrado." : ""}
              <ul className="checks">
                {alertas.map((a, i) => (
                  <li key={i}>
                    “{a.trecho}”: {a.regra}. {a.dica}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Bloco>
      )}

      <Bloco titulo="Checklist de lançamento" ajuda="Marque o que já fez. Fica guardado neste navegador.">
        <ul className="fab-check">
          {checklist.map((c, i) => (
            <li key={i}>
              <label className="marca">
                <input type="checkbox" checked={d.feitos.includes(i)} onChange={(e) => set({ feitos: e.target.checked ? [...d.feitos, i] : d.feitos.filter((x) => x !== i) })} />
                <span>
                  <strong>{c.quando}.</strong> {c.tarefa}
                </span>
              </label>
            </li>
          ))}
        </ul>
        <p className="note">
          {d.feitos.length} de {checklist.length} feitos.
        </p>
      </Bloco>
    </div>
  );
}
