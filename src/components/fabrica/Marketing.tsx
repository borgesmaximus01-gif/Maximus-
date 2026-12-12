"use client";

import { useMemo, useState } from "react";
import { bioEHashtags, calendario30, calendarioParaTexto, checarHonestidade, copyAida, copyBab, copyPas, notaDeHonestidade, sequenciaEmails, type Oferta, type Pilar } from "@/lib/fabrica/marketing";
import { slug } from "@/lib/fabrica/texto";
import { Bloco, BotaoCopiar, BotaoIA, Campo, baixar } from "./ui";
import type { SecaoProps } from "./tipos";

const PILARES: Record<Pilar, string> = { educar: "Educar", conectar: "Conectar", provar: "Provar", vender: "Vender" };
const MODELOS = ["AIDA", "PAS", "BAB"] as const;

export default function Marketing({ d, set, aviso }: SecaoProps<"marketing">) {
  const [modelo, setModelo] = useState<(typeof MODELOS)[number]>("AIDA");
  const [variacoes, setVariacoes] = useState("");
  const o: Oferta = d;
  const pronto = d.produto.trim().length >= 3;
  const cal = useMemo(() => (pronto ? calendario30(o, d.rodada) : []), [pronto, d.produto, d.publico, d.dor, d.rodada]); // eslint-disable-line react-hooks/exhaustive-deps
  const copy = useMemo(() => (pronto ? (modelo === "AIDA" ? copyAida(o) : modelo === "PAS" ? copyPas(o) : copyBab(o)) : ""), [pronto, modelo, d.produto, d.publico, d.dor, d.beneficio, d.oferta, d.cta]); // eslint-disable-line react-hooks/exhaustive-deps
  const emails = useMemo(() => (pronto ? sequenciaEmails(o) : []), [pronto, d.produto, d.publico, d.oferta, d.cta, d.marca]); // eslint-disable-line react-hooks/exhaustive-deps
  const bio = useMemo(() => bioEHashtags(o), [d.produto, d.publico]); // eslint-disable-line react-hooks/exhaustive-deps
  const alertas = useMemo(() => checarHonestidade(d.texto), [d.texto]);

  return (
    <div className="fab-secao">
      <Bloco titulo="O que você vai divulgar" ajuda="Preencha o que sabe; o resto fica entre colchetes para você completar com fatos verdadeiros.">
        <div className="form">
          <Campo rotulo="Produto ou serviço" valor={d.produto} aoMudar={(v) => set({ produto: v })} max={120} dica="Ex.: curso de fotografia para celular" largo />
          <Campo rotulo="Para quem" valor={d.publico} aoMudar={(v) => set({ publico: v })} max={120} />
          <Campo rotulo="Marca ou seu nome" valor={d.marca} aoMudar={(v) => set({ marca: v })} max={80} />
          <Campo rotulo="Problema que a pessoa sente" valor={d.dor} aoMudar={(v) => set({ dor: v })} max={240} dica="Ex.: as fotos saem tremidas e escuras" largo />
          <Campo rotulo="O que ela passa a conseguir" valor={d.beneficio} aoMudar={(v) => set({ beneficio: v })} max={240} dica="Ex.: tirar fotos nítidas à noite" largo />
          <Campo rotulo="Oferta (só o que é real)" valor={d.oferta} aoMudar={(v) => set({ oferta: v })} max={240} dica="Ex.: 7 dias de reembolso e acesso por 1 ano" largo />
          <Campo rotulo="Pedido final" valor={d.cta} aoMudar={(v) => set({ cta: v })} max={120} dica="Ex.: Veja como funciona no link da bio" />
        </div>
        {!pronto && <p className="note">Escreva o nome do produto para montar o calendário, os textos e os e-mails.</p>}
      </Bloco>

      {pronto && (
        <>
          <Bloco
            titulo="Calendário de 30 dias"
            ajuda="Quatro semanas: ensinar, conectar, provar e, só depois, vender com mais força. Dia sim, dia não, uma chamada para a oferta."
            acoes={
              <>
                <button type="button" className="ask peq" onClick={() => set({ rodada: d.rodada + 1 })}>
                  Outra versão
                </button>
                <button type="button" className="ask peq" onClick={() => baixar(`${slug(d.produto)}-calendario.txt`, calendarioParaTexto(cal), "text/plain;charset=utf-8")}>
                  Baixar
                </button>
                <BotaoCopiar texto={calendarioParaTexto(cal)} onAviso={aviso} />
              </>
            }
          >
            {[1, 2, 3, 4].map((sem) => (
              <div key={sem} className="fab-semana">
                <h4>Semana {sem}</h4>
                <div className="fab-grade pequena">
                  {cal
                    .filter((x) => x.semana === sem)
                    .map((x) => (
                      <article key={x.dia} className={`fab-dia ${x.pilar}`}>
                        <p className="note">
                          Dia {x.dia} · {PILARES[x.pilar]} · {x.formato}
                        </p>
                        <p>{x.tema}</p>
                      </article>
                    ))}
                </div>
              </div>
            ))}
          </Bloco>

          <Bloco titulo="Texto de divulgação" ajuda="Três estruturas clássicas, preenchidas com os seus dados. Troque as frases por palavras do seu público.">
            <div className="seg-btns" role="group" aria-label="Estrutura do texto">
              {MODELOS.map((m) => (
                <button key={m} type="button" className={modelo === m ? "on" : ""} aria-pressed={modelo === m} onClick={() => setModelo(m)}>
                  {m === "AIDA" ? "AIDA: atenção, interesse, desejo, ação" : m === "PAS" ? "PAS: problema, agitação, solução" : "BAB: antes, depois, ponte"}
                </button>
              ))}
            </div>
            <pre className="fab-texto" tabIndex={0}>{copy}</pre>
            <div className="row">
              <BotaoCopiar texto={copy} onAviso={aviso} />
              <button type="button" className="ask peq" onClick={() => set({ texto: copy })}>
                Checar honestidade
              </button>
              <BotaoIA tarefa="copy" rotulo="3 variações com IA" dados={() => ({ produto: d.produto, publico: d.publico, dor: d.dor, beneficio: d.beneficio, oferta: d.oferta, cta: d.cta, tipo: "um post", canal: "Instagram" })} aoTexto={setVariacoes} />
            </div>
            {variacoes && (
              <>
                <pre className="fab-texto" tabIndex={0}>{variacoes}</pre>
                <div className="row">
                  <BotaoCopiar texto={variacoes} onAviso={aviso} />
                  <button type="button" className="ask peq" onClick={() => set({ texto: variacoes.slice(0, 8000) })}>
                    Checar honestidade
                  </button>
                </div>
              </>
            )}
          </Bloco>

          <Bloco titulo="Sequência de 5 e-mails" ajuda="Os trechos entre colchetes são seus: preencha com fatos. Boas-vindas, valor, história, dúvidas e oferta.">
            {emails.map((e, i) => (
              <details key={i} className="fab-cap">
                <summary>
                  Dia {e.dia}: {e.assunto}
                </summary>
                <pre className="fab-texto" tabIndex={0}>{e.corpo}</pre>
                <div className="row">
                  <BotaoCopiar texto={`Assunto: ${e.assunto}\n\n${e.corpo}`} onAviso={aviso} />
                </div>
              </details>
            ))}
          </Bloco>

          <Bloco titulo="Bio e hashtags">
            <ul className="fab-lista">
              {bio.bio.map((b) => (
                <li key={b}>
                  <span>{b}</span>
                  <BotaoCopiar texto={b} onAviso={aviso} />
                </li>
              ))}
            </ul>
            <p className="note">{bio.hashtags.join(" ")}</p>
          </Bloco>
        </>
      )}

      <Bloco titulo="Checagem de honestidade" ajuda="Cole qualquer texto de venda. A checagem procura promessa de resultado ou de dinheiro, escassez inventada, números sem fonte e superlativos sem prova: o que o Código de Defesa do Consumidor e o Conar tratam como propaganda enganosa e o que faz o público desconfiar.">
        <Campo rotulo="Texto a conferir" valor={d.texto} aoMudar={(v) => set({ texto: v })} area={6} max={8000} />
        {d.texto.trim() && (
          <div className={`fab-aval ${alertas.some((a) => a.nivel === "grave") ? "longo" : alertas.length ? "curto" : "ok"}`} role="status">
            <strong>Nota: {notaDeHonestidade(alertas)}/100</strong>
            {alertas.length === 0 ? " Nenhum exagero encontrado. Isso não substitui a sua revisão." : ""}
            <ul className="checks">
              {alertas.map((a, i) => (
                <li key={i}>
                  <strong>{a.nivel === "grave" ? "Grave" : "Atenção"}:</strong> “{a.trecho}”. {a.regra}. {a.dica}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="row">
          <BotaoIA tarefa="honesto" rotulo="Reescrever sem exageros (IA)" desligado={!d.texto.trim()} dados={() => ({ texto: d.texto })} aoTexto={(t) => set({ texto: t.slice(0, 8000) })} />
        </div>
      </Bloco>
    </div>
  );
}
