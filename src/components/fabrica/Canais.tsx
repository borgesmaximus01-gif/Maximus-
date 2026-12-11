"use client";

import { useMemo, useState } from "react";
import { CANAIS, checarCanal, checklistCanal, ideiasCanal, notaDoCanal, palavrasParaMinutos, roteiroCanal, type TipoCanal } from "@/lib/fabrica/canais";
import { Bloco, BotaoCopiar, BotaoIA, Campo, numero } from "./ui";
import type { SecaoProps } from "./tipos";

const MINUTOS = [3, 5, 8, 10, 15, 20];
const TIPOS: TipoCanal[] = ["historia", "dark"];

export default function Canais({ d, set, irPara, mudar, projeto, aviso }: SecaoProps<"canais">) {
  const [texto, setTexto] = useState("");
  const pb = CANAIS[d.tipo];
  const pronto = d.tema.trim().length >= 3;
  const ideias = useMemo(() => ideiasCanal(d.tipo, d.tema, d.rodada, 12), [d.tipo, d.tema, d.rodada]);
  const esqueleto = useMemo(() => (pronto ? roteiroCanal(d.tipo, d.tema, d.minutos) : []), [pronto, d.tipo, d.tema, d.minutos]);
  const alertas = useMemo(() => (texto.trim() ? checarCanal(texto, d.tipo) : []), [texto, d.tipo]);
  const nota = notaDoCanal(alertas);

  const enviar = (tema: string, linhas: string[]) => {
    mudar("roteiro", { tema, plataforma: "youtube", duracao: Math.min(900, Math.max(15, d.minutos * 60)), tom: "sério", texto: linhas.join("\n") });
    aviso("Roteiro enviado. Preencha cada [lacuna] com um fato e a fonte antes de gravar.");
    irPara("video");
  };

  return (
    <div className="fab-secao">
      <Bloco titulo="Seu canal" ajuda="Canais sem rosto e de história funcionam quando o conteúdo é verdadeiro, bem contado e original. Aqui você tem o método, ideias, um esqueleto de roteiro com lacunas para os fatos (o MAXIMUS não inventa fato) e uma checagem dos erros que mais derrubam esse tipo de canal.">
        <div className="seg-btns" role="group" aria-label="Tipo de canal">
          {TIPOS.map((t) => (
            <button key={t} type="button" className={d.tipo === t ? "on" : ""} aria-pressed={d.tipo === t} onClick={() => set({ tipo: t })}>
              {CANAIS[t].nome}
            </button>
          ))}
        </div>
        <div className="form">
          <Campo rotulo="Tema do vídeo" valor={d.tema} aoMudar={(v) => set({ tema: v })} max={120} dica={d.tipo === "historia" ? "Ex.: a queda de Constantinopla" : "Ex.: o caso do Mary Celeste"} largo />
          <label className="field">
            <span>Duração</span>
            <select value={d.minutos} onChange={(e) => set({ minutos: numero(e.target.value, 1, 20) })}>
              {MINUTOS.map((m) => (
                <option key={m} value={m}>
                  {m} min
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="note">{pb.resumo}</p>
      </Bloco>

      <Bloco titulo="O método" ajuda={`Para ${d.minutos} min, a narração tem cerca de ${palavrasParaMinutos(d.minutos)} palavras.`}>
        <details open>
          <summary>Estrutura do vídeo</summary>
          <ul className="fab-lista">
            {pb.estrutura.map((e) => (
              <li key={e.parte}>
                <span>
                  {e.parte} · cerca de {Math.max(5, Math.round((d.minutos * 60 * e.peso) / 100))} s
                  <small>{e.dica}</small>
                </span>
              </li>
            ))}
          </ul>
        </details>
        {(
          [
            ["Pesquisa e fontes", pb.pesquisa],
            ["Produção", pb.producao],
            ["Riscos e regras", pb.riscos],
            ["Formatos que funcionam", pb.formatos],
            ["O que medir", pb.metricas],
            ["Erros comuns", pb.erros],
          ] as const
        ).map(([nome, itens]) => (
          <details key={nome}>
            <summary>{nome}</summary>
            <ul className="fab-lista">
              {itens.map((x) => (
                <li key={x}>
                  <span>{x}</span>
                </li>
              ))}
            </ul>
          </details>
        ))}
        <p className="note">As regras das plataformas e de direitos autorais mudam e variam por país. Confira a política atual do YouTube e, em caso de dúvida jurídica, consulte um advogado.</p>
      </Bloco>

      <Bloco
        titulo="Ideias de vídeo"
        acoes={
          <>
            <button type="button" className="ask peq" disabled={!pronto} onClick={() => set({ rodada: d.rodada + 1 })}>
              Outras ideias
            </button>
            <BotaoCopiar texto={ideias.map((i) => i.titulo).join("\n")} />
          </>
        }
      >
        {!pronto && <p className="note">Escreva o tema (pelo menos 3 letras) para ver as ideias.</p>}
        <ul className="fab-lista">
          {ideias.map((i) => (
            <li key={i.titulo}>
              <span>
                {i.titulo}
                <small>{i.formato}</small>
              </span>
              <button type="button" className="ask peq" onClick={() => enviar(i.titulo, roteiroCanal(d.tipo, d.tema, d.minutos))}>
                Roteirizar
              </button>
            </li>
          ))}
        </ul>
      </Bloco>

      <Bloco
        titulo="Esqueleto de roteiro"
        ajuda="Cada trecho entre [colchetes] é um fato que você precisa preencher, com a fonte. Sem isso o vídeo não está pronto."
        acoes={
          <>
            <BotaoCopiar texto={esqueleto.join("\n")} />
            <button type="button" className="ask peq" disabled={!pronto} onClick={() => enviar(d.tema, esqueleto)}>
              Enviar ao roteiro
            </button>
            <button type="button" className="ask peq" disabled={!pronto} onClick={() => setTexto(esqueleto.join("\n"))}>
              Checar
            </button>
          </>
        }
      >
        <pre className="fab-texto" tabIndex={0}>{esqueleto.join("\n") || "Escreva o tema para ver o esqueleto."}</pre>
        <div className="row">
          <BotaoIA tarefa="roteiro" rotulo="Escrever com a IA" desligado={!pronto} dados={() => ({ tema: d.tema, publico: "quem gosta do assunto", plataforma: "YouTube", duracao: String(d.minutos * 60), tom: "sério", cta: "se inscrever para o próximo episódio", pontos: pb.estrutura.map((e) => e.parte).join("\n"), nicho: d.tipo })} aoTexto={(t) => setTexto(t)} />
        </div>
      </Bloco>

      <Bloco titulo="Checar o roteiro" ajuda="Cole o texto da narração. A checagem procura citação sem fonte, acusação a pessoa real, estereótipo, gancho enganoso, música de terceiros, datas sem fonte e lacunas. Ela ajuda, mas não substitui conferir os fatos.">
        <div className="form">
          <Campo rotulo="Texto da narração" area={8} valor={texto} aoMudar={setTexto} max={30_000} />
        </div>
        <div className="row">
          <button type="button" className="ask peq" onClick={() => setTexto(projeto.roteiro.texto)} disabled={!projeto.roteiro.texto.trim()}>
            Usar o texto do roteiro de vídeo
          </button>
        </div>
        {texto.trim() && (
          <>
            <p className="note" role="status">
              Nota de cuidado: {nota} de 100 · {alertas.length ? `${alertas.length} ponto${alertas.length > 1 ? "s" : ""} a rever` : "nada encontrado pelas regras"}
            </p>
            <ul className="fab-lista">
              {alertas.map((a, i) => (
                <li key={`${a.regra}-${i}`}>
                  <span>
                    <b>{a.nivel === "grave" ? "Grave" : "Atenção"}: {a.regra}</b> — “{a.trecho}”
                    <small>{a.dica}</small>
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Bloco>

      <Bloco titulo="Checklist de produção" acoes={<BotaoCopiar texto={checklistCanal(d.tipo).map((x) => `[ ] ${x}`).join("\n")} />}>
        <ul className="fab-lista">
          {checklistCanal(d.tipo).map((x) => (
            <li key={x}>
              <span>{x}</span>
            </li>
          ))}
        </ul>
      </Bloco>
    </div>
  );
}
