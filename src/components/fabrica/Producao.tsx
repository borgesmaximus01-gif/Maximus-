"use client";

import { useMemo, useState } from "react";
import { escreverSrt } from "@/lib/legendas";
import { PLATAFORMAS, TONS, type Plataforma, type Tom } from "@/lib/fabrica/roteiro";
import { IDIOMAS, INFO, type Idioma } from "@/lib/producao/idiomas";
import { NOME_TIPO, TIPOS_FONTE, dominio, fontesDeEstudo, validarFonte, validarIdeia, type Fonte, type TipoFonte } from "@/lib/producao/pesquisa";
import { ajustarADuracao, legendasDaVersao, roteiroBaseIdioma } from "@/lib/producao/roteiro";
import { revisar, type Revisao } from "@/lib/producao/revisao";
import { MAX_VERSOES_POR_IDIOMA, NOME_ESTADO, avancar, criarVersao, hashTexto, linhasDe, type Rede, type Versao } from "@/lib/producao/estado";
import { LIMITES, montarPacote } from "@/lib/producao/pacote";
import { escreverVtt } from "@/lib/producao/vtt";
import { mmss } from "@/lib/fabrica/roteiro";
import { Bloco, BotaoIA, Campo, baixar, ids, numero } from "./ui";
import type { SecaoProps } from "./tipos";

const hojeIso = () => new Date().toLocaleDateString("sv");
const agoraIso = () => new Date().toISOString();

/**
 * Produção de vídeo em três idiomas: pesquisa com fontes e datas, validação de ideias, roteiro e legendas por idioma, revisão,
 * voz, pacote de publicação e registro de versões. Cada idioma tem as suas versões e o seu pacote; nada se mistura.
 * O MAXIMUS não cria contas e não publica: produzido e publicado são registros que você informa.
 */
export default function Producao({ d, set, projeto, aviso }: SecaoProps<"producao">) {
  const [idioma, setIdioma] = useState<Idioma>("pt");
  const [ideiaId, setIdeiaId] = useState("");
  const [versaoId, setVersaoId] = useState("");
  const [novaFonte, setNovaFonte] = useState<Fonte>(() => ({ id: "", titulo: "", url: "", data: "", consultadaEm: hojeIso(), tipo: "reportagem", idioma: "", resumo: "" }));
  const [errosFonte, setErrosFonte] = useState<string[]>([]);
  const [novaIdeia, setNovaIdeia] = useState({ titulo: "", angulo: "", fontes: [] as string[] });
  const [terceiros, setTerceiros] = useState("");
  const [rev, setRev] = useState<{ id: string; r: Revisao } | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [prod, setProd] = useState({ arquivo: "", motor: "espeak-ng", duracao: "" });
  const [pub, setPub] = useState({ rede: "youtube" as Rede, url: "", data: hojeIso() });

  const ideia = d.ideias.find((i) => i.id === ideiaId) ?? d.ideias[0];
  const versoes = d.versoes.filter((v) => v.idioma === idioma && (!ideia || v.ideiaId === ideia.id));
  const v = d.versoes.find((x) => x.id === versaoId && x.idioma === idioma) ?? versoes[versoes.length - 1];
  const fontesDaIdeia = useMemo(() => d.fontes.filter((f) => ideia?.fontes.includes(f.id)), [d.fontes, ideia]);
  const validacao = useMemo(() => (ideia ? validarIdeia(ideia, d.fontes, hojeIso()) : null), [ideia, d.fontes]);
  const linhas = useMemo(() => (v ? linhasDe(v.texto) : []), [v]);
  const cues = useMemo(() => (v ? legendasDaVersao(linhas, v.idioma, v.duracaoAudio || undefined) : []), [v, linhas]);

  const trocarVersao = (id: string, parte: Partial<Versao>) => set({ versoes: d.versoes.map((x) => (x.id === id ? { ...x, ...parte } : x)) });
  const falha = (m: string) => aviso(m);

  const addFonte = () => {
    const f = { ...novaFonte, id: ids() };
    const e = validarFonte(f, hojeIso());
    setErrosFonte(e.map((x) => x.msg));
    if (e.length) return;
    if (d.fontes.length >= 40) return falha("Limite de 40 fontes. Apague as que não usa mais.");
    set({ fontes: [...d.fontes, { ...f, titulo: f.titulo.trim(), resumo: f.resumo.trim() }] });
    setNovaFonte({ ...novaFonte, id: "", titulo: "", url: "", data: "", resumo: "" });
    aviso("Fonte registrada.");
  };

  const importarEstudo = () => {
    const novas = projeto.estudos.lista.flatMap((e) => fontesDeEstudo(e, ids)).filter((f) => !d.fontes.some((x) => x.titulo === f.titulo && x.data === f.data));
    if (!novas.length) return falha("Não há estudo novo do YouTube para importar. Faça um estudo pela API oficial na aba Estudo.");
    set({ fontes: [...d.fontes, ...novas].slice(0, 40) });
    aviso(`${novas.length} sinal(is) de demanda importado(s) do Estudo, com a data de cada estudo.`);
  };

  const addIdeia = () => {
    if (novaIdeia.titulo.trim().length < 3) return falha("Dê um título à ideia.");
    if (d.ideias.length >= 20) return falha("Limite de 20 ideias.");
    const id = ids();
    set({ ideias: [...d.ideias, { id, titulo: novaIdeia.titulo.trim().slice(0, 160), angulo: novaIdeia.angulo.trim().slice(0, 300), fontes: novaIdeia.fontes }] });
    setIdeiaId(id);
    setNovaIdeia({ titulo: "", angulo: "", fontes: [] });
  };

  const salvarVersao = async (texto: string, titulo?: string) => {
    if (!ideia) return falha("Registre uma ideia antes de criar versões.");
    if (d.versoes.filter((x) => x.idioma === idioma).length >= MAX_VERSOES_POR_IDIOMA) return falha(`Limite de ${MAX_VERSOES_POR_IDIOMA} versões por idioma. Apague versões antigas.`);
    const nova = await criarVersao({ id: ids(), ideiaId: ideia.id, idioma, texto, plataforma: d.plataforma, duracao: d.duracao, existentes: d.versoes, agora: agoraIso(), titulo: titulo ?? v?.titulo ?? "" });
    set({ versoes: [...d.versoes, nova] });
    setVersaoId(nova.id);
    setRev(null);
    setConfirmar(false);
  };

  const modelo = () =>
    void salvarVersao(roteiroBaseIdioma({ tema: d.tema, publico: d.publico, duracao: d.duracao, pontos: (d.pontos[idioma] ?? "").split("\n"), cta: d.cta, tom: d.tom as Tom }, idioma).join("\n"));

  const editarTexto = async (texto: string) => {
    if (!v || v.estado !== "rascunho") return;
    trocarVersao(v.id, { texto: texto.slice(0, 6000), hash: await hashTexto(texto) });
    setRev(null);
  };

  const revisarAgora = () => {
    if (!v) return;
    const fs = d.fontes.filter((f) => ideia?.fontes.includes(f.id));
    setRev({ id: v.id, r: revisar({ idioma: v.idioma, linhas, plataforma: v.plataforma, duracaoAlvo: v.duracao, cues, fontes: fs, textosDeTerceiros: terceiros.trim() ? [terceiros] : [], veredito: validacao?.veredito }) });
  };

  const passo = async (pedido: Parameters<typeof avancar>[1]) => {
    if (!v) return;
    const r = avancar(v, pedido, agoraIso(), hojeIso());
    if (!r.ok) return falha(r.erro);
    trocarVersao(v.id, r.versao);
    setConfirmar(false);
    aviso(`Versão ${r.versao.numero} (${INFO[v.idioma].nome}): ${NOME_ESTADO[r.versao.estado].toLowerCase()}.`);
  };

  const pacote = () => {
    if (!v) return;
    const r = montarPacote(v, fontesDaIdeia, d.contas[v.idioma]?.nome);
    if (!r.ok) return falha(r.erro);
    baixar(`maximus-${r.pasta}.zip`, r.zip, "application/zip");
    aviso(`Pacote de ${INFO[v.idioma].nome} baixado. Ele não inclui áudio nem vídeo e não publica nada.`);
  };

  const ouvir = () => {
    const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!s || !v) return falha("Este navegador não tem voz de leitura.");
    s.cancel();
    const voz = s.getVoices().find((x) => x.lang.toLowerCase().startsWith(INFO[v.idioma].locale.slice(0, 2).toLowerCase()));
    if (!voz) return falha(`Este aparelho não tem voz instalada em ${INFO[v.idioma].nome}. Use o script de voz local (abaixo) ou instale uma voz no sistema.`);
    const u = new SpeechSynthesisUtterance(linhas.map((l) => l.replace(/^\d+\.\s*/, "")).join(" "));
    u.voice = voz;
    u.lang = voz.lang;
    s.speak(u);
  };

  const fonteErro = (f: Fonte) => validarFonte(f, hojeIso()).map((x) => x.msg);
  const podeEditar = v?.estado === "rascunho";
  const outraVersao = IDIOMAS.filter((i) => i !== idioma).flatMap((i) => d.versoes.filter((x) => x.idioma === i && x.ideiaId === ideia?.id)).sort((a, b) => b.criadoEm.localeCompare(a.criadoEm))[0];

  return (
    <div className="fab-secao">
      <Bloco titulo="Produção de vídeo em três idiomas" ajuda="Pesquisa com fonte e data, ideia validada, roteiro e legenda por idioma, revisão, voz e pacote. Cada idioma tem as suas versões e o seu pacote. O MAXIMUS não cria contas nem publica: produzido e publicado são registros que você informa.">
        <div className="form">
          <Campo rotulo="Tema" valor={d.tema} aoMudar={(x) => set({ tema: x })} max={120} largo />
          <Campo rotulo="Para quem" valor={d.publico} aoMudar={(x) => set({ publico: x })} max={120} />
          <label className="field">
            <span>Formato</span>
            <select value={d.plataforma} onChange={(e) => set({ plataforma: e.target.value as Plataforma })}>
              {(Object.keys(PLATAFORMAS) as Plataforma[]).map((k) => (
                <option key={k} value={k}>
                  {PLATAFORMAS[k].nome}
                </option>
              ))}
            </select>
          </label>
          <Campo rotulo="Duração alvo (s)" tipo="number" valor={d.duracao} aoMudar={(x) => set({ duracao: numero(x, 15, 900) })} min={15} max={900} />
          <label className="field">
            <span>Tom</span>
            <select value={d.tom} onChange={(e) => set({ tom: e.target.value as Tom })}>
              {TONS.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
        </div>
      </Bloco>

      <Bloco
        titulo="1. Pesquisa: fontes com data"
        ajuda="Registre o que você leu ou viu, com o endereço, a data de publicação e o que a fonte mostra, nas suas palavras. O MAXIMUS não raspa YouTube, TikTok nem site algum. Sinais de demanda vêm do Estudo (API oficial do YouTube) ou de números que você mesmo anotar."
        acoes={
          <button type="button" className="ask peq" onClick={importarEstudo}>
            Importar do Estudo
          </button>
        }
      >
        <div className="form">
          <Campo rotulo="Título da fonte" valor={novaFonte.titulo} aoMudar={(x) => setNovaFonte({ ...novaFonte, titulo: x })} max={160} />
          <Campo rotulo="Endereço (https://…)" valor={novaFonte.url} aoMudar={(x) => setNovaFonte({ ...novaFonte, url: x })} max={500} />
          <Campo rotulo="Publicada em" tipo="date" valor={novaFonte.data} aoMudar={(x) => setNovaFonte({ ...novaFonte, data: x })} />
          <Campo rotulo="Consultada em" tipo="date" valor={novaFonte.consultadaEm} aoMudar={(x) => setNovaFonte({ ...novaFonte, consultadaEm: x })} />
          <label className="field">
            <span>Tipo</span>
            <select value={novaFonte.tipo} onChange={(e) => setNovaFonte({ ...novaFonte, tipo: e.target.value as TipoFonte })}>
              {TIPOS_FONTE.map((t) => (
                <option key={t} value={t}>
                  {NOME_TIPO[t]}
                </option>
              ))}
            </select>
          </label>
          <Campo rotulo="O que ela mostra (suas palavras)" valor={novaFonte.resumo} aoMudar={(x) => setNovaFonte({ ...novaFonte, resumo: x })} max={400} area={3} />
        </div>
        {errosFonte.length > 0 && (
          <ul className="note erro" role="alert">
            {errosFonte.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        )}
        <div className="row">
          <button type="button" className="ask" onClick={addFonte}>
            Registrar fonte
          </button>
        </div>
        <ul className="fab-lista">
          {d.fontes.map((f) => (
            <li key={f.id}>
              <span>
                <strong>{f.titulo}</strong> · {f.data} · {dominio(f.url) ?? "endereço inválido"} · {NOME_TIPO[f.tipo]}
                {fonteErro(f).length > 0 && <em className="note erro"> ({fonteErro(f)[0]})</em>}
              </span>
              <button type="button" className="ask peq" onClick={() => set({ fontes: d.fontes.filter((x) => x.id !== f.id), ideias: d.ideias.map((i) => ({ ...i, fontes: i.fontes.filter((y) => y !== f.id) })) })}>
                Apagar
              </button>
            </li>
          ))}
        </ul>
        {!d.fontes.length && <p className="note">Nenhuma fonte registrada ainda.</p>}
      </Bloco>

      <Bloco titulo="2. Ideias e validação" ajuda="A validação confere evidência mínima (fontes, data, demanda, ângulo próprio). Ela não prevê audiência nem renda.">
        <div className="form">
          <Campo rotulo="Ideia de vídeo" valor={novaIdeia.titulo} aoMudar={(x) => setNovaIdeia({ ...novaIdeia, titulo: x })} max={160} largo />
          <Campo rotulo="Seu ângulo próprio (o que só você traz)" valor={novaIdeia.angulo} aoMudar={(x) => setNovaIdeia({ ...novaIdeia, angulo: x })} max={300} area={2} />
        </div>
        <fieldset className="fab-fontes">
          <legend>Fontes desta ideia</legend>
          {d.fontes.map((f) => (
            <label key={f.id}>
              <input type="checkbox" checked={novaIdeia.fontes.includes(f.id)} onChange={(e) => setNovaIdeia({ ...novaIdeia, fontes: e.target.checked ? [...novaIdeia.fontes, f.id].slice(0, 12) : novaIdeia.fontes.filter((x) => x !== f.id) })} /> {f.titulo}
            </label>
          ))}
        </fieldset>
        <div className="row">
          <button type="button" className="ask" onClick={addIdeia}>
            Adicionar ideia
          </button>
        </div>
        {d.ideias.length > 0 && (
          <div className="seg-btns" role="group" aria-label="Ideias">
            {d.ideias.map((i) => (
              <button key={i.id} type="button" className={ideia?.id === i.id ? "on" : ""} aria-pressed={ideia?.id === i.id} onClick={() => setIdeiaId(i.id)}>
                {i.titulo.slice(0, 30)}
              </button>
            ))}
          </div>
        )}
        {ideia && validacao && (
          <div>
            <p role="status">
              <strong>{validacao.veredito === "validada" ? "Evidência mínima atendida" : validacao.veredito === "parcial" ? "Parcial: falta evidência" : "Fraca: falta evidência"}</strong> · {ideia.titulo}
            </p>
            <ul className="fab-lista">
              {validacao.criterios.map((c) => (
                <li key={c.chave}>
                  <span>
                    {c.ok ? "✔" : "✘"} {c.texto}
                  </span>
                </li>
              ))}
            </ul>
            <button type="button" className="ask peq" onClick={() => set({ ideias: d.ideias.filter((i) => i.id !== ideia.id) })}>
              Apagar ideia
            </button>
          </div>
        )}
      </Bloco>

      <Bloco titulo="3. Roteiro por idioma" ajuda="Cada idioma tem as suas versões. Escreva os pontos e o pedido final no idioma da versão. Texto de outro idioma é barrado na revisão.">
        <div className="seg-btns" role="group" aria-label="Idioma da versão">
          {IDIOMAS.map((i) => (
            <button key={i} type="button" className={idioma === i ? "on" : ""} aria-pressed={idioma === i} onClick={() => { setIdioma(i); setVersaoId(""); setRev(null); }}>
              {INFO[i].nome}
            </button>
          ))}
        </div>
        <div className="form">
          <Campo rotulo={`Pontos principais em ${INFO[idioma].nome} (um por linha)`} valor={d.pontos[idioma] ?? ""} aoMudar={(x) => set({ pontos: { ...d.pontos, [idioma]: x.slice(0, 1500) } })} max={1500} area={3} largo />
          <Campo rotulo={`Pedido final em ${INFO[idioma].nome}`} valor={d.cta} aoMudar={(x) => set({ cta: x })} max={160} />
          <Campo rotulo="Conta ou canal deste idioma (informado por você)" valor={d.contas[idioma]?.nome ?? ""} aoMudar={(x) => set({ contas: { ...d.contas, [idioma]: { rede: d.contas[idioma]?.rede ?? "youtube", nome: x, conferidoEm: hojeIso() } } })} max={80} dica="Vazio = conta ainda não informada" />
        </div>
        <div className="row">
          <button type="button" className="ask" onClick={modelo} disabled={!ideia}>
            Nova versão com o modelo
          </button>
          {idioma !== "pt" && outraVersao && (
            <BotaoIA tarefa="adaptar" rotulo="Adaptar com IA" dados={() => ({ texto: outraVersao.texto, idioma, duracao: String(d.duracao) })} aoTexto={(t) => void salvarVersao(t)} />
          )}
          {!ideia && <span className="note">Adicione uma ideia primeiro.</span>}
        </div>
        {versoes.length > 0 && (
          <div className="seg-btns" role="group" aria-label="Versões deste idioma">
            {versoes.map((x) => (
              <button key={x.id} type="button" className={v?.id === x.id ? "on" : ""} aria-pressed={v?.id === x.id} onClick={() => { setVersaoId(x.id); setRev(null); }}>
                v{x.numero} · {NOME_ESTADO[x.estado]}
              </button>
            ))}
          </div>
        )}
      </Bloco>

      {v && (
        <>
          <Bloco titulo={`Versão ${v.numero} em ${INFO[v.idioma].nome}: ${NOME_ESTADO[v.estado]}`} ajuda={podeEditar ? "Rascunho: você pode editar. Depois de revisada, a versão fica fixa; para mudar, crie uma nova versão." : "Esta versão está fixa. Para mudar o texto, crie uma nova versão a partir dela."} acoes={<button type="button" className="ask peq" onClick={() => void salvarVersao(v.texto)}>Nova versão a partir desta</button>}>
            <Campo rotulo="Narração (uma ideia por linha)" valor={v.texto} aoMudar={(x) => void editarTexto(x)} area={10} max={6000} />
            <p className="note">
              {linhas.length} linhas · versão {v.numero} · SHA-256 {v.hash.slice(0, 12)}…
            </p>
            <div className="form">
              <Campo rotulo={`Título (até ${LIMITES.titulo})`} valor={v.titulo} aoMudar={(x) => trocarVersao(v.id, { titulo: x.slice(0, LIMITES.titulo) })} max={LIMITES.titulo} />
              <Campo rotulo="Descrição" valor={v.descricao} aoMudar={(x) => trocarVersao(v.id, { descricao: x.slice(0, 2000) })} max={2000} area={3} />
              <Campo rotulo="Etiquetas (separadas por vírgula)" valor={v.tags} aoMudar={(x) => trocarVersao(v.id, { tags: x.slice(0, LIMITES.tags) })} max={LIMITES.tags} />
            </div>
          </Bloco>

          <Bloco titulo="4. Legendas" ajuda={v.duracaoAudio ? `Tempos ajustados à narração medida (${v.duracaoAudio.toFixed(1)} s).` : "Tempos estimados pelo ritmo médio de fala do idioma. Depois de gravar a voz, informe a duração real para ajustá-los."} acoes={<><button type="button" className="ask peq" onClick={() => baixar(`legendas-${v.idioma}-v${v.numero}.srt`, escreverSrt(cues), "text/plain")}>Baixar .srt</button><button type="button" className="ask peq" onClick={() => baixar(`legendas-${v.idioma}-v${v.numero}.vtt`, escreverVtt(cues, INFO[v.idioma].locale), "text/vtt")}>Baixar .vtt</button></>}>
            <ol className="fab-lista">
              {cues.slice(0, 12).map((c, i) => (
                <li key={i}>
                  <span>
                    {mmss(c.ini)}–{mmss(c.fim)} · {c.texto}
                  </span>
                </li>
              ))}
            </ol>
            {cues.length > 12 && <p className="note">… e mais {cues.length - 12} legendas no arquivo.</p>}
          </Bloco>

          <Bloco titulo="5. Revisão e aprovação" ajuda="A revisão automática bloqueia o que é objetivamente errado (idioma trocado, lacuna, promessa de ganho, cópia). A aprovação é sua.">
            <Campo rotulo="Conferir originalidade: cole aqui textos de terceiros que você consultou (não ficam guardados)" valor={terceiros} aoMudar={setTerceiros} area={3} max={20000} />
            <div className="row">
              <button type="button" className="ask" onClick={revisarAgora}>
                Revisar agora
              </button>
            </div>
            {rev?.id === v.id && (
              <div role="status">
                <p>
                  <strong>{rev.r.aprovavel ? "Sem bloqueios" : `${rev.r.bloqueios} bloqueio(s)`}</strong> · {rev.r.avisos} aviso(s)
                </p>
                <ul className="fab-lista">
                  {rev.r.achados.map((a, i) => (
                    <li key={i}>
                      <span className={a.gravidade === "bloqueio" ? "note erro" : "note"}>
                        {a.gravidade === "bloqueio" ? "Bloqueio: " : "Aviso: "}
                        {a.msg}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {v.estado === "rascunho" && (
              <button type="button" className="ask" disabled={!rev || rev.id !== v.id || !rev.r.aprovavel} onClick={() => void passo({ para: "revisado", revisaoAprovavel: !!rev?.r.aprovavel, hashAtual: v.hash })}>
                Marcar como revisada
              </button>
            )}
            {v.estado === "revisado" && (
              <div className="row">
                <label>
                  <input type="checkbox" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} /> Li o roteiro e aprovo esta versão para produção
                </label>
                <button type="button" className="ask" onClick={() => void passo({ para: "aprovado", confirmadoPeloDono: confirmar })}>
                  Aprovar
                </button>
              </div>
            )}
          </Bloco>

          <Bloco titulo="6. Voz" ajuda="Prévia pelo navegador (usa as vozes do seu aparelho) e narração final com voz aberta no seu computador. Nada é enviado a servidor.">
            <div className="row">
              <button type="button" className="ask peq" onClick={ouvir}>
                Ouvir prévia
              </button>
              <button type="button" className="ask peq" onClick={() => typeof window !== "undefined" && window.speechSynthesis?.cancel()}>
                Parar
              </button>
            </div>
            <p className="note">
              Narração com voz aberta: baixe o pacote, descompacte e rode <code>node scripts/voz-local.mjs &lt;pasta&gt;</code> (motor espeak-ng por padrão, ou <code>--motor piper --modelo voz.onnx</code>). O script gera <code>narracao.wav</code>, mede a duração e grava legendas ajustadas. A voz do espeak-ng é robótica; a qualidade do Piper depende do modelo que você baixar e da licença dele. Se a voz for sintética e realista, a plataforma pede que você declare isso.
            </p>
          </Bloco>

          <Bloco titulo="7. Pacote e registro" ajuda="O pacote só sai depois da aprovação. Produzido e publicado são registros feitos por você, passo a passo.">
            <div className="row">
              <button type="button" className="ask" onClick={pacote} disabled={v.estado === "rascunho" || v.estado === "revisado"}>
                Baixar pacote de {INFO[v.idioma].nome} (.zip)
              </button>
            </div>
            {v.estado === "aprovado" && (
              <div className="form">
                <Campo rotulo="Arquivo de áudio/vídeo produzido" valor={prod.arquivo} aoMudar={(x) => setProd({ ...prod, arquivo: x })} max={120} dica="narracao.wav" />
                <Campo rotulo="Motor de voz" valor={prod.motor} aoMudar={(x) => setProd({ ...prod, motor: x })} max={60} />
                <Campo rotulo="Duração medida (s)" valor={prod.duracao} aoMudar={(x) => setProd({ ...prod, duracao: x })} max={8} dica="41.3" />
                <button
                  type="button"
                  className="ask"
                  onClick={() => {
                    const dur = prod.duracao.trim() ? numero(prod.duracao, 0, 3600) : 0;
                    void passo({ para: "produzido", arquivo: prod.arquivo, motor: prod.motor, duracaoAudio: dur });
                  }}
                >
                  Registrar como produzido
                </button>
              </div>
            )}
            {v.estado === "produzido" && (
              <div className="form">
                <label className="field">
                  <span>Rede</span>
                  <select value={pub.rede} onChange={(e) => setPub({ ...pub, rede: e.target.value as Rede })}>
                    <option value="youtube">YouTube</option>
                    <option value="tiktok">TikTok</option>
                  </select>
                </label>
                <Campo rotulo="Endereço do vídeo publicado" valor={pub.url} aoMudar={(x) => setPub({ ...pub, url: x })} max={300} dica="https://…" />
                <Campo rotulo="Publicado em" tipo="date" valor={pub.data} aoMudar={(x) => setPub({ ...pub, data: x })} />
                <label>
                  <input type="checkbox" checked={confirmar} onChange={(e) => setConfirmar(e.target.checked)} /> Eu mesmo(a) publiquei, com a minha conta
                </label>
                <button type="button" className="ask" onClick={() => void passo({ para: "publicado", rede: pub.rede, url: pub.url, data: pub.data, confirmadoPeloDono: confirmar })}>
                  Registrar como publicado
                </button>
              </div>
            )}
            {v.estado === "publicado" && v.publicacao && (
              <p role="status">
                Publicado no {v.publicacao.rede} em {v.publicacao.data}: {v.publicacao.url} <em>(informado por você; o MAXIMUS não verifica)</em>
              </p>
            )}
            <ol className="fab-lista" aria-label="Histórico">
              {v.historico.map((h, i) => (
                <li key={i}>
                  <span>
                    {h.em.slice(0, 16).replace("T", " ")} · {NOME_ESTADO[h.estado]} · {h.nota}
                  </span>
                </li>
              ))}
            </ol>
            <button type="button" className="ask peq" onClick={() => { set({ versoes: d.versoes.filter((x) => x.id !== v.id) }); setVersaoId(""); }}>
              Apagar esta versão
            </button>
          </Bloco>
        </>
      )}
      <p className="note">Contas de YouTube e TikTok: o MAXIMUS não cria nem acessa contas. Crie-as você mesmo, publique com elas e registre aqui o endereço.</p>
    </div>
  );
}
