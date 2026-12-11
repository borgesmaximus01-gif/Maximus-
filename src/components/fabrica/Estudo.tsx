"use client";

import { useEffect, useMemo, useState } from "react";
import { analisar, AMOSTRA_MIN, titulosComPadroes, type Estudo as EstudoTipo } from "@/lib/estudo/analise";
import { lerAmostras } from "@/lib/estudo/importar";
import { chaveValida, coletarYouTube, type Autenticacao } from "@/lib/estudo/youtube";
import { lerConexoes, mudarConexoes } from "@/lib/conexoes";
import { Bloco, BotaoCopiar, Campo } from "./ui";
import type { SecaoProps } from "./tipos";

const DURACOES = ["qualquer duração", "curtos (até 4 min)", "médios (4 a 20 min)", "longos (mais de 20 min)"] as const;
const DUR_ID = ["qualquer", "curto", "medio", "longo"] as const;
const PERIODOS = ["últimos 3 meses", "último ano", "últimos 3 anos"] as const;
const DIAS = [90, 365, 1095] as const;
const MAX_ESTUDOS = 6;

const paraTexto = (e: EstudoTipo) =>
  [`${e.nome} (${e.n} vídeos, ${e.criadoEm})`, ...e.licoes.map((l) => `- ${l}`), e.titulosTop.length ? `Títulos que mais renderam:\n${e.titulosTop.map((t) => `- ${t.titulo}`).join("\n")}` : ""].filter(Boolean).join("\n");

export default function Estudo({ d, set, projeto, aviso }: SecaoProps<"estudos">) {
  const [tema, setTema] = useState(projeto.ideias.tema);
  const [dur, setDur] = useState<string>(DURACOES[0]);
  const [per, setPer] = useState<string>(PERIODOS[1]);
  const [chave, setChave] = useState("");
  const [salva, setSalva] = useState(false);
  const [google, setGoogle] = useState<string | undefined>(undefined);
  const [colado, setColado] = useState("");
  const [nomeLista, setNomeLista] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [novo, setNovo] = useState<EstudoTipo | null>(null);

  useEffect(() => {
    const c = lerConexoes();
    setSalva(Boolean(c.youtube?.chave));
    setGoogle(c.google?.access && (!c.google.expira || Date.now() < c.google.expira) ? c.google.access : undefined);
  }, []);

  const ganhadores = useMemo(() => [...new Set([...(novo?.ganhadores ?? []), ...d.lista.flatMap((e) => e.ganhadores)])], [novo, d.lista]);
  const sugestoes = useMemo(() => titulosComPadroes(tema, ganhadores, 8), [tema, ganhadores]);

  const guardarChave = () => {
    const c = chave.trim();
    if (!chaveValida(c)) return setErro("Essa chave não parece certa. Ela tem de 20 a 80 letras e números, sem espaços.");
    mudarConexoes((x) => ({ ...x, youtube: { chave: c } }));
    setChave("");
    setSalva(true);
    setErro("");
    aviso("Chave guardada só neste navegador.");
  };
  const apagarChave = () => {
    mudarConexoes((x) => ({ ...x, youtube: undefined }));
    setSalva(false);
    aviso("Chave removida deste navegador.");
  };

  const estudarYouTube = async () => {
    const auth: Autenticacao = salva ? { chave: lerConexoes().youtube?.chave } : google ? { token: google } : {};
    setErro("");
    setNovo(null);
    setOcupado(true);
    try {
      const am = await coletarYouTube({ tema, duracao: DUR_ID[Math.max(0, DURACOES.indexOf(dur as (typeof DURACOES)[number]))], dias: DIAS[Math.max(0, PERIODOS.indexOf(per as (typeof PERIODOS)[number]))] }, auth);
      if (!am.length) setErro("O YouTube não devolveu vídeos para esse assunto neste período. Tente um assunto mais amplo ou um período maior.");
      else setNovo(analisar(am, `YouTube: ${tema.trim()}`, "youtube", Date.now(), tema));
    } catch (e) {
      setErro((e as Error).message || "Não consegui falar com o YouTube.");
    } finally {
      setOcupado(false);
    }
  };

  const analisarLista = () => {
    setErro("");
    const r = lerAmostras(colado);
    if (!r.amostras.length) return setNovo(null), setErro("Não achei nenhuma linha com título e número de views. Cada linha precisa de pelo menos: título e views.");
    const e = analisar(r.amostras, nomeLista.trim() || "Lista importada", "importado", Date.now(), tema);
    setNovo(e);
    aviso(`${r.amostras.length} vídeos lidos${r.ignoradas ? `; ${r.ignoradas} linhas ignoradas por falta de título ou views` : ""}${r.truncado ? "; li só os primeiros 300" : ""}.`);
  };

  const guardar = (e: EstudoTipo) => {
    set({ lista: [e, ...d.lista].slice(0, MAX_ESTUDOS) });
    setNovo(null);
    aviso("Estudo guardado. A IA da Fábrica passa a usar as lições nos pedidos.");
  };

  const Licoes = ({ e }: { e: EstudoTipo }) => (
    <>
      <ul className="fab-lista">
        {e.licoes.map((l) => (
          <li key={l}>
            <span>{l}</span>
          </li>
        ))}
      </ul>
      {e.titulosTop.length > 0 && (
        <details>
          <summary>Títulos que mais renderam</summary>
          <ul className="fab-lista">
            {e.titulosTop.map((t) => (
              <li key={t.titulo}>
                <span>
                  {t.titulo}
                  <small>
                    {t.canal ? `${t.canal} · ` : ""}
                    {t.views.toLocaleString("pt-BR")} views
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );

  return (
    <div className="fab-secao">
      <p className="note">
        O MAXIMUS não consegue “ler todo o YouTube e o TikTok”: as plataformas limitam o acesso e o TikTok não tem API aberta para estudar vídeos de outras pessoas. O que ele faz é estudar amostras de verdade, do seu nicho, e transformar o que anda junto com o sucesso em lições que alimentam o roteiro, o e-book, o curso e a copy. As lições mostram padrões da amostra; não provam o que fez o vídeo dar certo.
      </p>

      <Bloco titulo="Estudar um nicho no YouTube" ajuda="Pega os mais vistos do período e os mais recentes do assunto, via API oficial do YouTube, e compara os campeões com o vídeo comum. Cada estudo gasta cerca de 205 das 10.000 unidades grátis do dia.">
        <div className="form">
          <Campo rotulo="Assunto ou nicho" valor={tema} aoMudar={setTema} max={100} dica="Ex.: organização financeira" />
          <Campo rotulo="Duração" valor={dur} aoMudar={setDur} lista={DURACOES} />
          <Campo rotulo="Período" valor={per} aoMudar={setPer} lista={PERIODOS} />
        </div>
        <div className="row">
          <button type="button" className="ask" disabled={ocupado || tema.trim().length < 3 || (!salva && !google)} onClick={() => void estudarYouTube()}>
            {ocupado ? "Estudando…" : "Estudar agora"}
          </button>
          {!salva && !google && <span className="note">Falta a chave do YouTube (abaixo) ou a conta Google em Conexões.</span>}
          {!salva && google && <span className="note">Usando a conta Google conectada (o login vale 1 hora).</span>}
        </div>
        <details>
          <summary>{salva ? "Chave do YouTube guardada" : "Como conseguir a chave grátis do YouTube"}</summary>
          {salva ? (
            <div className="row">
              <span className="note">A chave fica só neste navegador e só é enviada ao Google.</span>
              <button type="button" className="ask peq" onClick={apagarChave}>
                Remover a chave
              </button>
            </div>
          ) : (
            <>
              <ol className="passos">
                <li>No Google Cloud Console, crie um projeto (não precisa de cartão para esta API).</li>
                <li>Ative a “YouTube Data API v3”.</li>
                <li>Em Credenciais, crie uma “Chave de API”. Restrinja a chave à YouTube Data API v3 e ao endereço deste site.</li>
                <li>Cole a chave abaixo.</li>
              </ol>
              <form
                className="linha-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  guardarChave();
                }}
              >
                <input type="password" autoComplete="off" spellCheck={false} value={chave} onChange={(e) => setChave(e.target.value)} placeholder="Chave de API do YouTube" aria-label="Chave de API do YouTube" maxLength={80} />
                <button className="ask">Guardar a chave</button>
              </form>
            </>
          )}
        </details>
      </Bloco>

      <Bloco titulo="Estudar uma lista sua (TikTok, Shorts, Reels)" ajuda="O TikTok não deixa estudar vídeos de outros por programa. Cole aqui o que você mesmo copiou ou exportou (por exemplo, do TikTok Studio ou de uma planilha): uma linha por vídeo, com título, views, curtidas, comentários, duração e data, nessa ordem; ou com cabeçalho. Separe por tab, ponto e vírgula, barra vertical ou vírgula.">
        <div className="form">
          <Campo rotulo="Nome da lista" valor={nomeLista} aoMudar={setNomeLista} max={80} dica="Ex.: TikToks de finanças que salvei" />
          <Campo rotulo="Linhas coladas" area={7} valor={colado} aoMudar={setColado} max={60_000} dica={"Como eu economizei 500 reais | 1,2 mil | 340 | 12 | 0:45 | 2026-03-09"} />
        </div>
        <div className="row">
          <button type="button" className="ask" disabled={!colado.trim()} onClick={analisarLista}>
            Analisar a lista
          </button>
        </div>
      </Bloco>

      {erro && (
        <p className="note erro" role="alert">
          {erro}
        </p>
      )}

      {novo && (
        <Bloco
          titulo={`Resultado: ${novo.nome}`}
          acoes={
            <>
              <BotaoCopiar texto={paraTexto(novo)} />
              {novo.n >= AMOSTRA_MIN && (
                <button type="button" className="ask peq" onClick={() => guardar(novo)}>
                  Guardar estudo
                </button>
              )}
            </>
          }
        >
          <Licoes e={novo} />
        </Bloco>
      )}

      {sugestoes.length > 0 && (
        <Bloco titulo="Títulos com o que funcionou" ajuda="Modelos que aplicam ao seu assunto os sinais que mais apareceram entre os campeões. São pontos de partida: reescreva com a sua voz e só use os que forem verdade para o seu conteúdo." acoes={<BotaoCopiar texto={sugestoes.join("\n")} />}>
          <ul className="fab-lista">
            {sugestoes.map((s) => (
              <li key={s}>
                <span>{s}</span>
              </li>
            ))}
          </ul>
        </Bloco>
      )}

      <Bloco titulo={`Estudos guardados (${d.lista.length} de ${MAX_ESTUDOS})`}>
        <label className="fab-check">
          <input type="checkbox" checked={d.usar} onChange={(e) => set({ usar: e.target.checked })} />
          <span>Usar os estudos guardados quando a IA escrever (ideias, roteiro, capítulos, aulas e copy)</span>
        </label>
        {d.lista.length === 0 && <p className="note">Nenhum estudo guardado ainda. Faça um estudo acima e guarde para a IA aprender com ele.</p>}
        {d.lista.map((e, i) => (
          <details key={`${e.nome}-${i}`}>
            <summary>
              {e.nome} · {e.n} vídeos · {e.criadoEm}
            </summary>
            <Licoes e={e} />
            <div className="row">
              <BotaoCopiar texto={paraTexto(e)} />
              <button type="button" className="ask peq" onClick={() => set({ lista: d.lista.filter((_, j) => j !== i) })}>
                Remover
              </button>
            </div>
          </details>
        ))}
      </Bloco>
    </div>
  );
}
