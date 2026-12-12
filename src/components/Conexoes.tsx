"use client";

import { useCallback, useEffect, useState } from "react";
import { lerConexoes, mudarConexoes, type Conexoes as C } from "@/lib/conexoes";
import { criarCofre, entrarCofre, enviarCofre, puxarCofre, recuperarCofre, sairCofre, trocarSenha, Conflito } from "@/lib/cofreCliente";
import { fraseValida } from "@/lib/cofre";
import * as sp from "@/lib/spotify";
import * as yt from "@/lib/google";
import { MODELOS_LOCAIS, MODELO_LOCAL_PADRAO, apagarModelo, descarregarLocal, gerarLocal, lerLocal, modeloBaixado, removerLocal, salvarLocal, webgpuSuportado, type ModeloLocalId } from "@/lib/llmlocal";
import ConselhoIA from "./ConselhoIA";
import { MODELOS_VOZ, VOZ_PADRAO, falarVoz, lerVoz, listarVozes, pararVoz, salvarVoz, ultimoErroVoz, type ConfigVoz, type VozConta } from "@/lib/voz";
import { PORTA_PONTE, acaoPC, estadoPC, type AcaoPC, type EstadoPC } from "@/lib/pc";
import { cofreParaZip, montarCofre } from "@/lib/obsidian/cofre";
import { lerCofrePasta } from "@/lib/obsidian/importar";
import { DOC_LIMITS, limparTexto, listarDocs, nomeSeguro, novoId, salvarDoc } from "@/lib/docs";
import { carregarProjeto } from "@/lib/fabrica/projeto";
import { load } from "@/lib/store";
import { baixar } from "./fabrica/ui";

/**
 * Conexões: cofre (PC e celular iguais), Spotify, YouTube e o seu computador.
 * Cada cartão diz o estado real e o que falta; nada finge estar conectado.
 */
type Props = { backup: () => string; restaurar: (texto: string) => boolean; onToast: (msg: string) => void };
type Evento = Event & { prompt: () => Promise<void> };

const ENV_SPOTIFY = process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID ?? "";
const ENV_GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

export default function Conexoes({ backup, restaurar, onToast }: Props) {
  const [c, setC] = useState<C>({});
  const recarregar = useCallback(() => setC(lerConexoes()), []);
  useEffect(recarregar, [recarregar]);
  const retorno = typeof location !== "undefined" ? `${location.origin}/conectar` : "/conectar";

  return (
    <section className="panel conexoes" role="tabpanel" aria-label="Conexões">
      <p className="lead">Ligue o MAXIMUS ao que você usa. As chaves ficam só neste aparelho; o cofre leva os seus dados ao celular cifrados.</p>
      <IANavegador onToast={onToast} />
      <ConselhoIA onToast={onToast} />
      <VozJarvis onToast={onToast} />
      <Cofre c={c} backup={backup} restaurar={restaurar} onToast={onToast} mudou={recarregar} />
      <Spotify c={c} retorno={retorno} mudou={recarregar} />
      <YouTube c={c} retorno={retorno} mudou={recarregar} />
      <SeuPC c={c} mudou={recarregar} />
      <Obsidian c={c} onToast={onToast} />
      <Instalar />
      <ul className="ledger planejado">
        <li>
          <strong>WhatsApp, ligações e e-mail</strong>
          <p>Planejados. WhatsApp exige a plataforma oficial da Meta com número verificado; ligações, um provedor pago por minuto. Ficam desligados até você decidir, para não gerar cobrança.</p>
        </li>
      </ul>
    </section>
  );
}

function Cartao({ titulo, estado, children }: { titulo: string; estado: "ligado" | "desligado" | "atencao"; children: React.ReactNode }) {
  return (
    <article className={`cartao-conexao ${estado}`}>
      <header>
        <h3>{titulo}</h3>
        <span className="selo">{estado === "ligado" ? "Conectado" : estado === "atencao" ? "Precisa de atenção" : "Desconectado"}</span>
      </header>
      {children}
    </article>
  );
}

/* ------------------------------------------------------------------ IA no navegador */
function VozJarvis({ onToast }: { onToast: (m: string) => void }) {
  const [cfg, setCfg] = useState<ConfigVoz>(VOZ_PADRAO);
  const [nova, setNova] = useState("");
  const [vozes, setVozes] = useState<VozConta[]>([]);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => setCfg(lerVoz()), []);
  const eleven = cfg.motor === "elevenlabs" && cfg.chave;
  const chaveValida = /^[\x21-\x7e]{8,200}$/.test(nova.trim());

  const testar = async (c: ConfigVoz) => {
    setOcupado(true);
    setMsg("");
    await new Promise<void>((fim) => {
      falarVoz("Boa tarde. Sou o Maximus, ao seu dispor. Tudo pronto para começarmos.", { onFim: fim });
    });
    const e = ultimoErroVoz();
    setOk(!e || c.motor !== "elevenlabs");
    setMsg(c.motor === "elevenlabs" ? (e ? `${e}. Falei com a voz do aparelho.` : "Funcionou: essa é a voz da ElevenLabs.") : "Essa é a voz do aparelho.");
    setOcupado(false);
  };
  const guardarChave = async () => {
    setOcupado(true);
    setMsg("");
    try {
      const lista = await listarVozes(nova.trim());
      const c = salvarVoz({ motor: "elevenlabs", chave: nova.trim() });
      setCfg(c);
      setNova("");
      setVozes(lista);
      onToast("Voz da ElevenLabs ligada.");
      await testar(c);
    } catch (e) {
      setOk(false);
      setMsg(`${(e as Error).message || "Não consegui falar com a ElevenLabs."} Confira a chave e tente de novo.`);
      setOcupado(false);
    }
  };
  const mudar = (p: Partial<ConfigVoz>) => setCfg(salvarVoz(p));

  return (
    <Cartao titulo="Voz do MAXIMUS (estilo Jarvis)" estado={eleven ? "ligado" : "desligado"}>
      <p>
        {eleven
          ? "Ligada: a voz neural da ElevenLabs fala no chat, no modo Jarvis e nas aulas. Se a ElevenLabs falhar ou acabar o limite, a voz do aparelho assume na mesma frase."
          : "Sem chave, o MAXIMUS usa a melhor voz masculina em português do seu aparelho, mais grave e calma. Para uma voz neural, cole uma chave da ElevenLabs (o plano grátis não pede cartão; tem um limite mensal de caracteres)."}
      </p>
      <p className="note">Não copio a voz de nenhum ator ou pessoa real. O tom de mordomo britânico, grave e formal vem de uma voz pronta da ElevenLabs (padrão: Daniel); você pode escolher qualquer outra voz da sua conta, inclusive uma sua.</p>
      <div className="linha-form">
        <input type="password" value={nova} onChange={(e) => setNova(e.target.value)} placeholder={eleven ? "Colar outra chave da ElevenLabs" : "Chave da ElevenLabs (xi-api-key)"} aria-label="Chave da ElevenLabs" autoComplete="off" spellCheck={false} />
        <button className="ask" onClick={guardarChave} disabled={ocupado || !chaveValida}>{ocupado ? "Testando…" : "Salvar e testar"}</button>
      </div>
      <div className="linha-form">
        <button className="ask" disabled={ocupado} onClick={() => testar(cfg)}>Ouvir a voz atual</button>
        {eleven && (
          <>
            <button
              className="ask"
              disabled={ocupado}
              onClick={async () => {
                try {
                  setVozes(await listarVozes(cfg.chave));
                } catch (e) {
                  setOk(false);
                  setMsg((e as Error).message);
                }
              }}
            >
              Listar as vozes da minha conta
            </button>
            <button
              className="ask"
              disabled={ocupado}
              onClick={() => {
                const c = salvarVoz({ motor: "navegador", chave: "" });
                setCfg(c);
                setVozes([]);
                pararVoz();
                setMsg("");
                onToast("Chave da ElevenLabs apagada deste aparelho.");
              }}
            >
              Apagar a chave
            </button>
          </>
        )}
      </div>
      {eleven && (
        <>
          {vozes.length > 0 && (
            <div className="linha-form">
              <select aria-label="Voz da ElevenLabs" value={cfg.voz} onChange={(e) => mudar({ voz: e.target.value })}>
                {!vozes.some((v) => v.id === cfg.voz) && <option value={cfg.voz}>Voz atual ({cfg.voz.slice(0, 6)}…)</option>}
                {vozes.map((v) => (
                  <option key={v.id} value={v.id}>{v.nome}{v.descricao ? `: ${v.descricao}` : ""}</option>
                ))}
              </select>
            </div>
          )}
          <div className="linha-form">
            <select aria-label="Modelo de voz" value={cfg.modelo} onChange={(e) => mudar({ modelo: e.target.value })}>
              {MODELOS_VOZ.map((m) => (
                <option key={m.id} value={m.id}>{m.nome}</option>
              ))}
            </select>
            <label>
              Velocidade {cfg.velocidade.toFixed(2)}
              <input type="range" min={0.7} max={1.2} step={0.02} value={cfg.velocidade} onChange={(e) => mudar({ velocidade: Number(e.target.value) })} aria-label="Velocidade da voz" />
            </label>
          </div>
        </>
      )}
      {msg && <p className={ok ? "note" : "erro"} role={ok ? "status" : "alert"}>{msg}</p>}
    </Cartao>
  );
}

function IANavegador({ onToast }: { onToast: (m: string) => void }) {
  const [ativo, setAtivo] = useState<ModeloLocalId | null>(null);
  const [escolhido, setEscolhido] = useState<ModeloLocalId>(MODELO_LOCAL_PADRAO);
  const [baixado, setBaixado] = useState(false);
  const [gpu, setGpu] = useState(true);
  const [frac, setFrac] = useState<number | null>(null);
  const [texto, setTexto] = useState("");
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  useEffect(() => {
    setGpu(webgpuSuportado());
    const c = lerLocal();
    if (c) {
      setAtivo(c.modelo);
      setEscolhido(c.modelo);
    }
  }, []);
  useEffect(() => {
    void modeloBaixado(escolhido).then(setBaixado);
  }, [escolhido, ativo, frac]);
  const M = MODELOS_LOCAIS.find((m) => m.id === escolhido) ?? MODELOS_LOCAIS[0];
  const ocupado = frac !== null;

  const ativar = async () => {
    setMsg("");
    setOk(false);
    setFrac(0);
    try {
      const { prepararLocal } = await import("@/lib/llmlocal");
      await prepararLocal(escolhido, (f, t) => {
        setFrac(f);
        setTexto(t.slice(0, 120));
      });
      const r = await gerarLocal(escolhido, [{ role: "user", content: "Responda só com o número: quanto é 8 vezes 7?" }], () => {});
      salvarLocal(escolhido);
      setAtivo(escolhido);
      setOk(true);
      setMsg(`Funcionou. O modelo respondeu: “${r.slice(0, 80)}”. A IA agora roda no seu aparelho.`);
      onToast("IA do navegador ligada.");
    } catch (e) {
      descarregarLocal();
      const m = (e as Error)?.message;
      setMsg(`Não deu certo: ${m && m !== "erro" ? m.slice(0, 160) : "não consegui baixar ou iniciar o modelo (confira a internet e se o navegador tem WebGPU)"}. Tente outro modelo ou use uma chave grátis abaixo.`);
    }
    setFrac(null);
  };

  return (
    <Cartao titulo="IA no seu aparelho (sem chave)" estado={ativo ? "ligado" : gpu ? "desligado" : "atencao"}>
      <p>
        {ativo
          ? <>Ligada: <b>{MODELOS_LOCAIS.find((m) => m.id === ativo)?.nome}</b>. As conversas não saem do seu aparelho e não gastam limite nenhum. Se você também colar uma chave abaixo, a chave tem prioridade.</>
          : "Um modelo de IA que roda na placa de vídeo do seu próprio aparelho: grátis, sem conta, sem chave e sem cartão. É menor e erra mais que as IAs grandes, mas responde assuntos gerais."}
      </p>
      {!gpu ? (
        <p className="erro" role="alert">Este navegador não tem WebGPU. Use o Chrome ou o Edge atualizado (PC ou Android), ou a chave grátis do cartão abaixo.</p>
      ) : (
        <>
          <div className="linha-form">
            <select aria-label="Modelo da IA do navegador" value={escolhido} onChange={(e) => setEscolhido(e.target.value as ModeloLocalId)} disabled={ocupado}>
              {MODELOS_LOCAIS.map((m) => (
                <option key={m.id} value={m.id}>{m.nome}, baixa {m.baixar}</option>
              ))}
            </select>
            <button className="ask" onClick={ativar} disabled={ocupado}>{ocupado ? "Carregando…" : ativo === escolhido ? "Testar de novo" : baixado ? "Ativar" : "Baixar e ativar"}</button>
            {ativo && (
              <button
                className="ask"
                disabled={ocupado}
                onClick={() => {
                  removerLocal();
                  descarregarLocal();
                  setAtivo(null);
                  setMsg("");
                  onToast("IA do navegador desligada.");
                }}
              >
                Desligar
              </button>
            )}
            {baixado && !ocupado && (
              <button
                className="ask"
                onClick={async () => {
                  if (ativo === escolhido) {
                    removerLocal();
                    setAtivo(null);
                  }
                  await apagarModelo(escolhido).catch(() => {});
                  setBaixado(false);
                  onToast("Download do modelo apagado do aparelho.");
                }}
              >
                Apagar download
              </button>
            )}
          </div>
          <p className="note">{M.nota} {M.memoria}. O download acontece uma vez (use Wi-Fi) e fica guardado no navegador.</p>
          {ocupado && (
            <p role="status" aria-live="polite">
              <progress max={1} value={frac ?? 0} aria-label="Progresso do carregamento" /> {Math.round((frac ?? 0) * 100)}% {texto}
            </p>
          )}
        </>
      )}
      {msg && <p className={ok ? "note" : "erro"} role={ok ? "status" : "alert"}>{msg}</p>}
    </Cartao>
  );
}

/* ------------------------------------------------------------------ cofre */
function Cofre({ c, backup, restaurar, onToast, mudou }: { c: C; backup: () => string; restaurar: (t: string) => boolean; onToast: (m: string) => void; mudou: () => void }) {
  const [aba, setAba] = useState<"criar" | "entrar" | "frase">("criar");
  const [nome, setNome] = useState("");
  const [senha, setSenha] = useState("");
  const [frase, setFrase] = useState("");
  const [senhaAtual, setSenhaAtual] = useState("");
  const [senhaNova, setSenhaNova] = useState("");
  const [auto, setAuto] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState("");
  const [novaFrase, setNovaFrase] = useState<string | null>(null);
  const faz = async (f: () => Promise<void>) => {
    setOcupado(true);
    setMsg("");
    try {
      await f();
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setOcupado(false);
      mudou();
    }
  };

  // Acabou de criar: mostra a frase de recuperação uma única vez.
  if (novaFrase)
    return (
      <Cartao titulo="Cofre: guarde a frase de recuperação" estado="atencao">
        <p>Seu cofre está pronto. Estas 24 palavras, <b>nesta ordem</b>, recuperam tudo se você esquecer a senha — são a única forma. Anote em papel e guarde num lugar seguro. Não mostramos de novo, e ninguém, nem nós, consegue recriá-las.</p>
        <ol className="frase-recup" aria-label="Frase de recuperação de 24 palavras">
          {novaFrase.split(" ").map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ol>
        <div className="botoes">
          <button className="ask" onClick={() => navigator.clipboard?.writeText(novaFrase).then(() => onToast("Frase copiada. Cole num lugar seguro e apague depois.")).catch(() => {})}>Copiar a frase</button>
          <button className="ask fraco" onClick={() => { setNovaFrase(null); onToast("Cofre pronto e sincronizando."); }}>Guardei em segurança</button>
        </div>
      </Cartao>
    );

  if (!c.cofre)
    return (
      <Cartao titulo="Cofre: o mesmo MAXIMUS no PC e no celular" estado="desligado">
        <p>Seus dados vão ao celular cifrados de ponta a ponta. A senha passa por Argon2id (uso intenso de memória) e cada acesso faz uma prova de trabalho — chutar senhas em massa fica caríssimo. Você recebe uma frase de 24 palavras para recuperar o cofre se esquecer a senha.</p>
        <div className="mini-abas" role="tablist" aria-label="Como abrir o cofre">
          <button role="tab" aria-selected={aba === "criar"} className={aba === "criar" ? "on" : ""} onClick={() => { setAba("criar"); setMsg(""); }}>Criar</button>
          <button role="tab" aria-selected={aba === "entrar"} className={aba === "entrar" ? "on" : ""} onClick={() => { setAba("entrar"); setMsg(""); }}>Já tenho (senha)</button>
          <button role="tab" aria-selected={aba === "frase"} className={aba === "frase" ? "on" : ""} onClick={() => { setAba("frase"); setMsg(""); }}>Recuperar (frase)</button>
        </div>
        {aba !== "frase" ? (
          <form
            className="linha-form"
            onSubmit={(e) => {
              e.preventDefault();
              faz(async () => {
                if (aba === "criar") {
                  const r = await criarCofre(nome, senha, backup(), auto);
                  setSenha("");
                  setNovaFrase(r.frase);
                } else {
                  const r = await entrarCofre(nome, senha, auto);
                  setSenha("");
                  if (r.texto && !restaurar(r.texto)) throw new Error("O conteúdo do cofre não é um backup válido. Nada foi alterado.");
                  if (r.fraseNova) setNovaFrase(r.fraseNova); // cofre antigo atualizado: mostra a frase de recuperação nova
                  else onToast(r.texto ? "Cofre aberto: trouxe os seus dados." : "Cofre aberto neste aparelho.");
                }
              });
            }}
          >
            <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="Nome do cofre (ex.: seu e-mail)" aria-label="Nome do cofre" autoComplete="username" required />
            <input value={senha} onChange={(e) => setSenha(e.target.value)} type="password" minLength={12} maxLength={200} placeholder="Senha (12+ caracteres, uma frase)" aria-label="Senha do cofre" autoComplete={aba === "criar" ? "new-password" : "current-password"} required />
            <label className="check">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Sincronizar sozinho
            </label>
            <button className="ask" disabled={ocupado}>{ocupado ? "Processando…" : aba === "criar" ? "Criar cofre" : "Abrir cofre"}</button>
          </form>
        ) : (
          <form
            className="linha-form"
            onSubmit={(e) => {
              e.preventDefault();
              faz(async () => {
                const remoto = await recuperarCofre(frase, nome, senha, auto);
                setFrase("");
                setSenha("");
                if (remoto && !restaurar(remoto)) throw new Error("O conteúdo do cofre não é um backup válido. Nada foi alterado.");
                onToast(remoto ? "Cofre recuperado pela frase. A senha nova já vale." : "Cofre recuperado (estava vazio). A senha nova já vale.");
              });
            }}
          >
            <textarea value={frase} onChange={(e) => setFrase(e.target.value)} rows={2} placeholder="As 24 palavras, separadas por espaço" aria-label="Frase de recuperação" required />
            <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={80} placeholder="Nome do cofre (o mesmo de antes)" aria-label="Nome do cofre" autoComplete="username" required />
            <input value={senha} onChange={(e) => setSenha(e.target.value)} type="password" minLength={12} maxLength={200} placeholder="Senha nova (12+ caracteres)" aria-label="Senha nova do cofre" autoComplete="new-password" required />
            <label className="check">
              <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} /> Sincronizar sozinho
            </label>
            <button className="ask" disabled={ocupado || !fraseValida(frase)}>{ocupado ? "Recuperando…" : "Recuperar e definir a senha nova"}</button>
          </form>
        )}
        {msg && <p className="erro" role="alert">{msg}</p>}
      </Cartao>
    );

  const quando = c.cofre.ultima ? new Date(c.cofre.ultima).toLocaleString("pt-BR") : "nunca";
  return (
    <Cartao titulo="Cofre: o mesmo MAXIMUS no PC e no celular" estado="ligado">
      <p>
        Cofre <b>{c.cofre.nome}</b>, versão {c.cofre.versao}, última sincronização {quando}.
      </p>
      <div className="botoes">
        <button className="ask" disabled={ocupado} onClick={() => faz(async () => {
          try {
            await enviarCofre(backup());
            onToast("Dados enviados ao cofre.");
          } catch (e) {
            if (!(e instanceof Conflito)) throw e;
            throw new Error("O cofre tem uma versão mais nova de outro aparelho. Use “Trazer do cofre” primeiro.");
          }
        })}>Enviar agora</button>
        <button className="ask" disabled={ocupado} onClick={() => faz(async () => {
          const t = await puxarCofre(true);
          if (!t) return onToast("O cofre está vazio.");
          if (!restaurar(t)) throw new Error("O conteúdo do cofre não é um backup válido.");
          onToast("Trouxe a versão do cofre.");
        })}>Trazer do cofre</button>
        <label className="check">
          <input type="checkbox" checked={c.cofre.auto} onChange={(e) => { mudarConexoes((x) => (x.cofre ? { ...x, cofre: { ...x.cofre, auto: e.target.checked } } : x)); mudou(); }} /> Sincronizar sozinho
        </label>
        <button className="ask fraco" onClick={() => { sairCofre(); mudou(); }}>Sair do cofre neste aparelho</button>
      </div>
      <details className="trocar-senha">
        <summary>Trocar a senha</summary>
        <form
          className="linha-form"
          onSubmit={(e) => {
            e.preventDefault();
            faz(async () => {
              await trocarSenha(c.cofre!.nome, senhaAtual, senhaNova);
              setSenhaAtual("");
              setSenhaNova("");
              onToast("Senha trocada. A senha antiga deixou de abrir o cofre; a frase de recuperação continua a mesma.");
            });
          }}
        >
          <input value={senhaAtual} onChange={(e) => setSenhaAtual(e.target.value)} type="password" maxLength={200} placeholder="Senha atual" aria-label="Senha atual" autoComplete="current-password" required />
          <input value={senhaNova} onChange={(e) => setSenhaNova(e.target.value)} type="password" minLength={12} maxLength={200} placeholder="Senha nova (12+ caracteres)" aria-label="Senha nova" autoComplete="new-password" required />
          <button className="ask" disabled={ocupado}>{ocupado ? "Trocando…" : "Trocar senha"}</button>
        </form>
      </details>
      {msg && <p className="erro" role="alert">{msg}</p>}
    </Cartao>
  );
}

/* ---------------------------------------------------------------- spotify */
function Spotify({ c, retorno, mudou }: { c: C; retorno: string; mudou: () => void }) {
  const [id, setId] = useState(c.spotify?.clientId ?? ENV_SPOTIFY);
  const [agora, setAgora] = useState<sp.Tocando>(null);
  const [q, setQ] = useState("");
  const [faixas, setFaixas] = useState<sp.Faixa[]>([]);
  const [listas, setListas] = useState<sp.Lista[]>([]);
  const [msg, setMsg] = useState("");
  const ligado = Boolean(c.spotify?.access);
  const faz = async (f: () => Promise<unknown>) => {
    setMsg("");
    try {
      await f();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const atualizar = useCallback(() => faz(async () => setAgora(await sp.tocandoAgora())), []);
  useEffect(() => {
    if (!ligado) return;
    atualizar();
    const t = setInterval(atualizar, 15_000);
    return () => clearInterval(t);
  }, [ligado, atualizar]);
  useEffect(() => setId(c.spotify?.clientId ?? ENV_SPOTIFY), [c.spotify?.clientId]);

  if (!ligado)
    return (
      <Cartao titulo="Spotify" estado="desligado">
        <ol className="passos">
          <li>Em developer.spotify.com, crie um app (Web API).</li>
          <li>
            Em Redirect URIs, cadastre exatamente: <code>{retorno}</code>
          </li>
          <li>Copie o Client ID e cole aqui.</li>
        </ol>
        <form className="linha-form" onSubmit={(e) => { e.preventDefault(); faz(() => sp.entrarSpotify(id.trim())); }}>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Client ID do Spotify" aria-label="Client ID do Spotify" pattern="[A-Za-z0-9]{16,64}" required />
          <button className="ask">Conectar Spotify</button>
        </form>
        <p className="note">Tocar, pausar e pular exigem Spotify Premium (regra do Spotify). Ver o que está tocando funciona em qualquer conta.</p>
        {msg && <p className="erro" role="alert">{msg}</p>}
      </Cartao>
    );
  return (
    <Cartao titulo="Spotify" estado="ligado">
      <div className="tocando">
        {agora?.faixa.capa ? <img src={agora.faixa.capa} alt="" width={56} height={56} /> : <span className="capa-vazia" aria-hidden="true" />}
        <div>
          <b>{agora ? agora.faixa.nome : "Nada tocando"}</b>
          <small>{agora?.faixa.artistas ?? "Abra o Spotify em algum aparelho."}</small>
        </div>
      </div>
      <div className="botoes controles" role="group" aria-label="Controles do Spotify">
        <button className="redondo" aria-label="Anterior" onClick={() => faz(async () => { await sp.anterior(); setTimeout(atualizar, 600); })}>⏮</button>
        <button className="redondo grande" aria-label={agora?.tocando ? "Pausar" : "Tocar"} onClick={() => faz(async () => { await (agora?.tocando ? sp.pausar() : sp.tocar()); setTimeout(atualizar, 600); })}>{agora?.tocando ? "⏸" : "▶"}</button>
        <button className="redondo" aria-label="Próxima" onClick={() => faz(async () => { await sp.proxima(); setTimeout(atualizar, 600); })}>⏭</button>
        <button className="ask fraco" onClick={() => faz(async () => setListas(await sp.minhasListas()))}>Minhas playlists</button>
      </div>
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); faz(async () => setFaixas(await sp.buscarFaixas(q))); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder="Buscar música" aria-label="Buscar no Spotify" />
        <button className="ask">Buscar</button>
      </form>
      {faixas.length > 0 && (
        <ul className="midia-lista">
          {faixas.map((f) => (
            <li key={f.uri}>
              {f.capa && <img src={f.capa} alt="" width={40} height={40} />}
              <span>
                {f.nome}
                <small>{f.artistas}</small>
              </span>
              <button className="ask fraco" onClick={() => faz(async () => { await sp.tocar([f.uri]); setTimeout(atualizar, 800); })}>Tocar</button>
            </li>
          ))}
        </ul>
      )}
      {listas.length > 0 && (
        <ul className="midia-lista">
          {listas.map((l) => (
            <li key={l.uri}>
              {l.capa && <img src={l.capa} alt="" width={40} height={40} />}
              <span>{l.nome}</span>
              <button className="ask fraco" onClick={() => faz(async () => { await sp.tocarLista(l.uri); setTimeout(atualizar, 800); })}>Tocar</button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="erro" role="alert">{msg}</p>}
      <button className="ask fraco" onClick={() => { sp.sairSpotify(); mudou(); }}>Desconectar Spotify</button>
    </Cartao>
  );
}

/* ---------------------------------------------------------------- youtube */
function YouTube({ c, retorno, mudou }: { c: C; retorno: string; mudou: () => void }) {
  const [id, setId] = useState(c.google?.clientId ?? ENV_GOOGLE);
  const [q, setQ] = useState("");
  const [videos, setVideos] = useState<yt.Video[]>([]);
  const [tocando, setTocando] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const ligado = Boolean(c.google?.access && (!c.google.expira || Date.now() < c.google.expira));
  const faz = async (f: () => Promise<unknown>) => {
    setMsg("");
    try {
      await f();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  useEffect(() => setId(c.google?.clientId ?? ENV_GOOGLE), [c.google?.clientId]);
  if (!ligado)
    return (
      <Cartao titulo="Conta Google e YouTube" estado={c.google?.access ? "atencao" : "desligado"}>
        <ol className="passos">
          <li>No Google Cloud Console, crie um projeto e ative a “YouTube Data API v3”.</li>
          <li>
            Crie um ID do cliente OAuth do tipo “Aplicativo da Web”. Origem: <code>{retorno.replace("/conectar", "")}</code>. Redirecionamento: <code>{retorno}</code>
          </li>
          <li>Cole o Client ID aqui. O login vale 1 hora (regra do Google para apps no navegador).</li>
        </ol>
        <form className="linha-form" onSubmit={(e) => { e.preventDefault(); yt.entrarGoogle(id.trim()); }}>
          <input value={id} onChange={(e) => setId(e.target.value)} placeholder="Client ID do Google" aria-label="Client ID do Google" pattern="[A-Za-z0-9._\-]{20,200}" required />
          <button className="ask">{c.google?.access ? "Entrar de novo" : "Conectar Google"}</button>
        </form>
      </Cartao>
    );
  return (
    <Cartao titulo="Conta Google e YouTube" estado="ligado">
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); faz(async () => setVideos(await yt.buscarVideos(q))); }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} maxLength={100} placeholder="Buscar no YouTube" aria-label="Buscar no YouTube" />
        <button className="ask">Buscar</button>
        <button type="button" className="ask fraco" onClick={() => faz(async () => setVideos(await yt.curtidos()))}>Meus curtidos</button>
      </form>
      {tocando && (
        <div className="player">
          <iframe src={yt.urlPlayer(tocando)} title="Vídeo do YouTube" allow="encrypted-media; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation" />
        </div>
      )}
      {videos.length > 0 && (
        <ul className="midia-lista">
          {videos.map((v) => (
            <li key={v.id}>
              {v.miniatura && <img src={v.miniatura} alt="" width={72} height={40} />}
              <span>
                {v.titulo}
                <small>{v.canal}</small>
              </span>
              <button className="ask fraco" onClick={() => setTocando(v.id)}>Assistir</button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="erro" role="alert">{msg}</p>}
      <button className="ask fraco" onClick={() => { yt.sairGoogle(); mudou(); }}>Desconectar Google</button>
    </Cartao>
  );
}

/* ----------------------------------------------------------------- seu PC */
function SeuPC({ c, mudou }: { c: C; mudou: () => void }) {
  const [token, setToken] = useState("");
  const [est, setEst] = useState<EstadoPC | null>(null);
  const [msg, setMsg] = useState("");
  const [saida, setSaida] = useState("");
  const [url, setUrl] = useState("");
  const [linha, setLinha] = useState("");
  const [pasta, setPasta] = useState("");
  const [itens, setItens] = useState<{ nome: string; pasta: boolean }[]>([]);
  const faz = async (f: () => Promise<unknown>) => {
    setMsg("");
    try {
      await f();
    } catch (e) {
      setMsg((e as Error).message);
    }
  };
  const ac = (a: AcaoPC) => faz(async () => setSaida((await acaoPC(a)).texto));
  useEffect(() => {
    if (c.pc) faz(async () => setEst(await estadoPC()));
  }, [c.pc]);

  if (!c.pc)
    return (
      <Cartao titulo="Seu PC" estado="desligado">
        <ol className="passos">
          <li>
            Baixe a ponte: <a href="/ponte/maximus_ponte.py" download>maximus_ponte.py</a> (precisa do Python 3 instalado).
          </li>
          <li>
            No PC, rode <code>python maximus_ponte.py</code>. Para comandos livres: <code>python maximus_ponte.py --total</code>.
          </li>
          <li>Cole aqui o token que aparecer no terminal.</li>
        </ol>
        <form
          className="linha-form"
          onSubmit={(e) => {
            e.preventDefault();
            faz(async () => {
              const cred = { token: token.trim(), porta: PORTA_PONTE };
              setEst(await estadoPC(cred));
              mudarConexoes((x) => ({ ...x, pc: cred }));
              setToken("");
              mudou();
            });
          }}
        >
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="Token de pareamento" aria-label="Token de pareamento da ponte" pattern="[A-Za-z0-9_\-]{16,128}" required autoComplete="off" />
          <button className="ask">Parear</button>
        </form>
        <p className="note">A ponte só escuta no próprio PC (127.0.0.1) e só aceita este site. Desligar, suspender e qualquer comando livre pedem “s” no teclado do PC. Funciona no Chrome e no Edge do mesmo computador; o navegador pode pedir permissão para “acessar apps neste dispositivo”.</p>
        {msg && <p className="erro" role="alert">{msg}</p>}
      </Cartao>
    );
  return (
    <Cartao titulo="Seu PC" estado={est ? "ligado" : "atencao"}>
      <p>{est ? <>Pareado com <b>{est.nome}</b> ({est.sistema}), modo {est.total ? "total" : "seguro"}.</> : "Pareado, mas a ponte não respondeu. Ela está rodando?"}</p>
      <div className="botoes controles" role="group" aria-label="Mídia do PC">
        <button className="redondo" aria-label="Faixa anterior" onClick={() => ac({ acao: "midia", tecla: "anterior" })}>⏮</button>
        <button className="redondo grande" aria-label="Tocar ou pausar" onClick={() => ac({ acao: "midia", tecla: "tocar_pausar" })}>⏯</button>
        <button className="redondo" aria-label="Próxima faixa" onClick={() => ac({ acao: "midia", tecla: "proxima" })}>⏭</button>
        <button className="redondo" aria-label="Diminuir volume" onClick={() => ac({ acao: "midia", tecla: "volume_menos" })}>−</button>
        <button className="redondo" aria-label="Aumentar volume" onClick={() => ac({ acao: "midia", tecla: "volume_mais" })}>+</button>
      </div>
      {est && est.apps.length > 0 && (
        <div className="botoes">
          {est.apps.map((a) => (
            <button key={a} className="ask fraco" onClick={() => ac({ acao: "abrir_app", nome: a })}>Abrir {a}</button>
          ))}
        </div>
      )}
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); ac({ acao: "abrir_url", url }); }}>
        <input value={url} onChange={(e) => setUrl(e.target.value)} type="url" placeholder="https://… abrir no PC" aria-label="Endereço para abrir no PC" />
        <button className="ask">Abrir</button>
      </form>
      {est && est.comandos.length > 0 && (
        <div className="botoes">
          {est.comandos.map((n) => (
            <button key={n} className="ask fraco" onClick={() => ac({ acao: "comando", nome: n })}>Rodar “{n}”</button>
          ))}
        </div>
      )}
      {est && est.pastas.length > 0 && (
        <div className="linha-form">
          <select value={pasta} onChange={(e) => setPasta(e.target.value)} aria-label="Pasta do PC">
            <option value="">Pasta…</option>
            {est.pastas.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button className="ask fraco" disabled={!pasta} onClick={() => faz(async () => setItens((await acaoPC({ acao: "listar", pasta })).itens ?? []))}>Listar</button>
        </div>
      )}
      {itens.length > 0 && (
        <ul className="midia-lista">
          {itens.slice(0, 50).map((i) => (
            <li key={i.nome}>
              <span>{i.pasta ? `${i.nome}/` : i.nome}</span>
              {!i.pasta && <button className="ask fraco" onClick={() => ac({ acao: "ler", pasta, caminho: i.nome })}>Ler</button>}
            </li>
          ))}
        </ul>
      )}
      {est?.total && (
        <form className="linha-form" onSubmit={(e) => { e.preventDefault(); ac({ acao: "executar", linha }); }}>
          <input value={linha} onChange={(e) => setLinha(e.target.value)} maxLength={500} placeholder="Comando livre (confirme no PC)" aria-label="Comando livre para o PC" />
          <button className="ask">Executar</button>
        </form>
      )}
      <div className="botoes">
        <button className="ask fraco" onClick={() => ac({ acao: "bloquear" })}>Bloquear</button>
        <button className="ask fraco" onClick={() => ac({ acao: "suspender" })}>Suspender</button>
        <button className="ask fraco" onClick={() => ac({ acao: "desligar" })}>Desligar</button>
        <button className="ask fraco" onClick={() => { mudarConexoes((x) => ({ ...x, pc: undefined })); setEst(null); mudou(); }}>Desparear</button>
      </div>
      {saida && <pre className="saida">{saida}</pre>}
      {msg && <p className="erro" role="alert">{msg}</p>}
    </Cartao>
  );
}

/* ---------------------------------------------------------------- obsidian */
function Obsidian({ c, onToast }: { c: C; onToast: (m: string) => void }) {
  const [pastas, setPastas] = useState<string[]>([]);
  const [pasta, setPasta] = useState("");
  const [msg, setMsg] = useState("");
  const [lendo, setLendo] = useState(false);
  useEffect(() => {
    if (!c.pc) return setPastas([]);
    estadoPC().then((e) => setPastas(e.pastas)).catch(() => setPastas([]));
  }, [c.pc]);

  const baixarCofre = () => {
    const s = load();
    const arquivos = montarCofre({ goals: s.goals, tarefas: s.tarefas, projeto: carregarProjeto(), agora: new Date() });
    const d = new Date();
    baixar(`maximus-obsidian-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.zip`, cofreParaZip(arquivos), "application/zip");
    setMsg(`Cofre gerado com ${arquivos.length} arquivos. Descompacte e, no Obsidian, use “Abrir pasta como cofre”.`);
  };

  const guardar = async (nome: string, texto: string, total: number) => {
    if (total >= DOC_LIMITS.maxDocs) return false;
    await salvarDoc({ id: novoId(), nome: nomeSeguro(nome), tipo: "md", texto: limparTexto(texto), criado: Date.now() });
    return true;
  };

  const importarArquivos = async (arquivos: File[]) => {
    setLendo(true);
    setMsg("");
    try {
      let total = (await listarDocs()).length;
      let ok = 0;
      for (const f of arquivos.slice(0, 100)) {
        if (!/\.md$/i.test(f.name) || f.size === 0 || f.size > DOC_LIMITS.textBytes) continue;
        const { obsidianParaTexto } = await import("@/lib/obsidian/importar");
        const t = obsidianParaTexto(await f.text());
        if (t.length < 20) continue;
        if (!(await guardar(f.name, t, total))) break;
        total++;
        ok++;
      }
      setMsg(ok ? `${ok} nota${ok > 1 ? "s" : ""} no Obsidian agora fazem parte da memória do MAXIMUS (Aprendizado > Biblioteca > Meus documentos).` : "Não encontrei notas .md com texto para importar.");
      if (ok) onToast(`${ok} notas importadas.`);
    } catch {
      setMsg("Não consegui guardar as notas neste navegador (armazenamento bloqueado ou cheio).");
    } finally {
      setLendo(false);
    }
  };

  const lerPelaPonte = async () => {
    setLendo(true);
    setMsg("");
    try {
      let total = (await listarDocs()).length;
      const r = await lerCofrePasta(
        pasta,
        { listar: async (p, cam) => (await acaoPC({ acao: "listar", pasta: p, caminho: cam })).itens ?? [], ler: async (p, cam) => (await acaoPC({ acao: "ler", pasta: p, caminho: cam })).texto },
        {},
      );
      let ok = 0;
      for (const n of r.notas) {
        if (!(await guardar(`obsidian/${n.caminho}`, n.texto, total))) break;
        total++;
        ok++;
      }
      setMsg(`${ok} nota${ok === 1 ? "" : "s"} lida${ok === 1 ? "" : "s"} da pasta “${pasta}”${r.pulados ? `; ${r.pulados} pulada${r.pulados > 1 ? "s" : ""}` : ""}${r.truncadas ? `; ${r.truncadas} cortada${r.truncadas > 1 ? "s" : ""} no limite de leitura da ponte` : ""}.`);
      if (ok) onToast(`${ok} notas lidas do Obsidian.`);
    } catch (e) {
      setMsg((e as Error).message || "Não consegui ler a pasta pela ponte.");
    } finally {
      setLendo(false);
    }
  };

  return (
    <Cartao titulo="Segundo cérebro (Obsidian)" estado="ligado">
      <p>O cofre do Obsidian leva para um só lugar o que o MAXIMUS sabe: agentes e como pensam, áreas da vida, acervo, método de canais, seus estudos, e-books, cursos, metas e tarefas, tudo ligado por links. Não leva chaves, contatos de clientes nem o seu perfil.</p>
      <div className="botoes">
        <button className="ask" onClick={baixarCofre}>Baixar o cofre (.zip)</button>
        <label className="ask fraco arquivo">
          Importar notas (.md)
          <input type="file" accept=".md,text/markdown" multiple className="sr" aria-label="Importar notas do Obsidian" disabled={lendo} onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) void importarArquivos(f); }} />
        </label>
      </div>
      {c.pc && pastas.length > 0 && (
        <div className="linha-form">
          <select value={pasta} onChange={(e) => setPasta(e.target.value)} aria-label="Pasta do Obsidian no PC">
            <option value="">Pasta do cofre no PC…</option>
            {pastas.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
          <button className="ask fraco" disabled={!pasta || lendo} onClick={() => void lerPelaPonte()}>{lendo ? "Lendo…" : "Ler o cofre pela ponte"}</button>
        </div>
      )}
      {!c.pc && <p className="note">Para ler um cofre que já está no seu PC de uma vez, pareie a Ponte do PC (cartão acima) apontando para a pasta do cofre. A ponte só lê; não escreve no seu computador.</p>}
      {msg && <p className="note" role="status">{msg}</p>}
    </Cartao>
  );
}

/* ---------------------------------------------------------------- instalar */
function Instalar() {
  const [evento, setEvento] = useState<Evento | null>(null);
  const [instalado, setInstalado] = useState(false);
  useEffect(() => {
    const pega = (e: Event) => {
      e.preventDefault();
      setEvento(e as Evento);
    };
    const ok = () => setInstalado(true);
    window.addEventListener("beforeinstallprompt", pega);
    window.addEventListener("appinstalled", ok);
    setInstalado(window.matchMedia?.("(display-mode: standalone)").matches ?? false);
    return () => {
      window.removeEventListener("beforeinstallprompt", pega);
      window.removeEventListener("appinstalled", ok);
    };
  }, []);
  return (
    <Cartao titulo="App no computador e no celular" estado={instalado ? "ligado" : "desligado"}>
      {instalado ? (
        <p>Instalado. O MAXIMUS abre em janela própria.</p>
      ) : evento ? (
        <button className="ask" onClick={async () => { await evento.prompt(); setEvento(null); }}>Instalar o MAXIMUS</button>
      ) : (
        <p>No Chrome ou Edge: menu do navegador, “Instalar MAXIMUS”. No celular: “Adicionar à tela inicial”.</p>
      )}
    </Cartao>
  );
}
