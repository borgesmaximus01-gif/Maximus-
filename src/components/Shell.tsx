"use client";

import { escolherAgente } from "@/lib/agenteAuto";
import AvisoIA from "./AvisoIA";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MODES, MODE_MAP } from "@/lib/modes";
import { think } from "@/lib/brain";
import * as calc from "@/lib/calc";
import { AGENTS } from "@/lib/agents";
import { addTask, removeTask, toMin, toggleTask } from "@/lib/agenda";
import { aplicar, autonomiaDe, descreverProposta, dispensadosDe, dispensar, operar, registrar } from "@/lib/operacao";
import { ponte } from "@/lib/ponte";
import { buscarCurso } from "@/lib/aula";
import { interpret, norm, rotuloLigacao, type Action, type TabId } from "@/lib/commands";
import {
  GOAL_AREAS,
  addCustom,
  addGoal,
  removeGoal,
  toggleGoal,
  type StoredGoal,
  emptyState,
  exportBackup,
  hoje,
  levelOf,
  load,
  loadChats,
  parseBackup,
  saveChats,
  type ChatMsg,
  mergeProfile,
  missionsOf,
  save,
  setRoda,
  streakOf,
  toggleFavorito,
  toggleMission,
  wipe,
  type State,
} from "@/lib/store";
import { LIMITS, type ModeId, type Profile } from "@/lib/security";
import { useSpeech } from "@/lib/useSpeech";
import { TOOLS, isTool, type SceneId } from "@/lib/scenes";
import { nomeDaAba } from "@/lib/menu";
import { MODULOS, acharItem, alvoId, itemAtivo, moduloAtual, type Item as ItemNav, type ModuloId } from "@/lib/modulos";
import { gravarNav, gravarPainel, lerNav, lerPainel, limitarPainel, registrarRecente, PAINEL_MIN } from "@/lib/navstore";
import type { Entrada } from "@/lib/paleta";
import type { Secao } from "./fabrica/tipos";
import Paleta from "./Paleta";
import Doca from "./Doca";
import { AjudaAtalhos, useAtalhos } from "./Atalhos";
import { CODIGO, METODOS } from "@/lib/codigo";
import { BotaoEmergencia } from "./BotaoEmergencia";
import { concluirOrdem, cumprirOrdem, inserirOrdem, novaOrdem } from "@/lib/ordens";
import { Conflito, cofreAuto, enviarCofre, puxarCofre } from "@/lib/cofreCliente";
import { ligarFaiscas } from "@/lib/faisca";
import { ATLAS_MAP } from "@/lib/atlas";
import { CenaSchema, MAX_OBJS, casa, criar, mudar, remover } from "@/lib/studio";
import type { PedidoCerebro } from "./Cerebro";
import { EVENTO as EVENTO_EXT, lerProjetosArmazenados, salvarProjetosArmazenados } from "@/lib/extensoes/armazem";
import { ativar as ativarProjeto, paraEnvio as projetoParaEnvio, type Projetos as ProjetosEstado } from "@/lib/extensoes/projetos";
import { garantirRoteador, memoriaParaChat, type TrechoChat } from "@/lib/neural/sessao";
import ImagemIA, { type EstadoImagem } from "./ImagemIA";
import HudJarvis from "./HudJarvis";
import Holofote from "./Holofote";
import Hoje from "./Hoje";
import RotinaPainel, { useRelogioRotinas } from "./RotinaPainel";
import { TabIcon } from "./icons";
import Trilho from "./Trilho";
import Library, { LIB_DEFAULT, type LibFilter } from "./Library";
import { Ring } from "./charts";
import Markdown from "./Markdown";
import StageBoundary from "./StageBoundary";
import { Emblema } from "./Emblema";
import { conversarEmFluxo } from "@/lib/chatclient";
import { cabecalhosIA, lerConselho, membrosComChave } from "@/lib/conselho";
import { estilo } from "@/lib/estilo";
import { PERFIS, PERFIS_IDS, aparelhoAtual, ehPerfil, lerPerfil, salvarPerfil, type PerfilId } from "@/lib/perfilGrafico";
import Chamada from "./Chamada";
import { adiarLigacao, agendarLigacao, avisarChamada, guardarLigacoes, lerLigacoes, ligacaoDevida, pedirPermissaoDeAviso, removerLigacao, MAX_ADIAMENTOS, type Ligacao } from "@/lib/ligacao";
import { gravar as gravarMem, ler as lerMem, podarExpirados as podarExp, LIMITE_ITENS } from "@/lib/memoriaMax";
import { estimarTokens } from "@/lib/telemetria/telemetria";
import { adicionarTrace, avaliarAutomatico, competenciaParaEnvio, gravarTraces, lerTraces, tarefaDoRotulo } from "@/lib/aprendizado/traces";
import { comprimir as comprimirMem, lembrarDaConversa, paraPromptRecuperado, recuperar as recuperarMem } from "@/lib/memoriaInteligente";

const Stage = dynamic(() => import("./Stage"), {
  ssr: false,
  loading: () => <div className="stage-loading">Carregando holograma…</div>,
});


/** Módulos pesados carregam só quando abertos: o início da aplicação baixa bem menos JavaScript. */
const carregando = () => <p className="note" role="status">Carregando módulo…</p>;
const Estudio = dynamic(() => import("./Estudio"), { ssr: false, loading: carregando });
const Midia = dynamic(() => import("./Midia"), { ssr: false, loading: carregando });
const Aula = dynamic(() => import("./Aula"), { ssr: false, loading: carregando });
const Nucleo = dynamic(() => import("./Nucleo"), { ssr: false, loading: carregando });
const Cripto = dynamic(() => import("./Cripto"), { ssr: false, loading: carregando });
const Fabrica = dynamic(() => import("./Fabrica"), { ssr: false, loading: carregando });
const ImperioPainel = dynamic(() => import("./ImperioPainel"), { ssr: false, loading: carregando });
const Conexoes = dynamic(() => import("./Conexoes"), { ssr: false, loading: carregando });
const Lab = dynamic(() => import("./Lab"), { ssr: false, loading: carregando });
const Research = dynamic(() => import("./Research"), { ssr: false, loading: carregando });
const Agente = dynamic(() => import("./Agente"), { ssr: false, loading: carregando });
const Cerebro = dynamic(() => import("./Cerebro"), { ssr: false, loading: carregando });
const JarvisVoz = dynamic(() => import("./JarvisVoz"), { ssr: false });
const Camera = dynamic(() => import("./Camera"), { ssr: false });

type Msg = ChatMsg;
type Tab = TabId;
const ACCENT = "#e6bb5a";

const INTRO: Record<ModeId, string> = {
  jarvis: "Sistemas online. Sou o MAXIMUS. Cuido do seu corpo, da sua mente, do seu dinheiro e da sua rotina como um só sistema. Por onde começamos?",
  treino: "Módulo de treino ativo. Me diga seu objetivo, quantos dias por semana você treina e onde, e eu monto o plano.",
  nutricao: "Módulo de nutrição ativo. Passe peso, altura, idade e sexo, ou escolha um atalho, e eu calculo suas metas.",
  sono: "Módulo de sono ativo. Sono bom é a base de todo o resto. Que horas você dorme e acorda hoje?",
  mente: "Módulo de mente ativo. Conte o que está acontecendo em uma ou duas frases e eu escolho a técnica certa.",
  espiritualidade: "Vida interior. Oração, leitura e virtude, com passos pequenos e constantes. Por onde quer começar?",
  financas: "Módulo de finanças ativo. Educativo e sem promessas. Qual é a sua renda mensal líquida e o seu maior incômodo com dinheiro?",
  carreira: "Módulo de carreira ativo. Qual é o seu momento profissional e onde você quer estar daqui a 12 meses?",
  estudos: "Módulo de estudos ativo. Aprender é treino: recuperar da memória e revisar no tempo certo. O que você quer aprender e para quando?",
  planejador: "Módulo de planejamento ativo. Me diga o objetivo e o prazo, e eu trabalho de trás para frente até o seu primeiro passo.",
  habitos: "Rotina. Um dia bem ordenado vale mais que um dia heroico. Como é o seu dia hoje, do acordar ao dormir?",
};

const intro = (m: ModeId): Msg[] => [{ role: "assistant", content: INTRO[m], intro: true }];
const hhmm = (d = new Date()) => `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;

export default function Shell() {
  const [mode, setMode] = useState<ModeId>("jarvis");
  const [perfilG, setPerfilG] = useState<PerfilId>("equilibrado");
  const [projetosX, setProjetosX] = useState<ProjetosEstado>({ ativo: null, itens: [] });
  useEffect(() => {
    const ler = () => setProjetosX(lerProjetosArmazenados());
    ler();
    window.addEventListener(EVENTO_EXT, ler);
    return () => window.removeEventListener(EVENTO_EXT, ler);
  }, []);
  useEffect(() => setPerfilG(lerPerfil(aparelhoAtual())), []);
  const modeNow = mode;
  const [tab, setTab] = useState<Tab>("chat");
  const [state, setState] = useState<State>(emptyState);
  const [ready, setReady] = useState(false);
  const [chats, setChats] = useState<Record<ModeId, Msg[]>>(() =>
    Object.fromEntries(MODES.map((m) => [m.id, intro(m.id)])) as Record<ModeId, Msg[]>,
  );
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [fluxo, setFluxo] = useState(false);
  const [link, setLink] = useState<"aguardando" | "llm" | "local">("aguardando");
  const [clock, setClock] = useState("");
  const [toast, setToast] = useState<{ msg: string; undo?: State } | null>(null);
  const estadoRef = useRef<State>(emptyState());
  const avisarRotina = useCallback((msg: string) => setToast({ msg }), []);
  const [timer, setTimer] = useState<{ fim: number } | null>(null);
  const [resta, setResta] = useState(0);
  const [cursoCmd, setCursoCmd] = useState<string | undefined>();
  const [temaCmd, setTemaCmd] = useState<string | undefined>();
  const [atlas, setAtlas] = useState<string | null>(null);
  const [peca, setPeca] = useState<string | null>(null);
  const [img, setImg] = useState<EstadoImagem | null>(null);
  const [pedidoVideo, setPedidoVideo] = useState<{ texto: string; n: number } | undefined>();
  const [legendasPedido, setLegendasPedido] = useState<{ linhas: string[]; n: number } | undefined>();
  const [pedidoCerebro, setPedidoCerebro] = useState<PedidoCerebro | undefined>();
  const [sugestao, setSugestao] = useState<{ modo: ModeId; conf: number } | null>(null);
  const [autoSearch, setAutoSearch] = useState({ q: "", n: 0 });
  const [autoLib, setAutoLib] = useState({ q: "", n: 0 });
  const [voz, setVoz] = useState(false);
  const [abertura, setAbertura] = useState<string | undefined>();
  const [chamando, setChamando] = useState<Ligacao | null>(null);
  const chamandoRef = useRef<Ligacao | null>(null);
  const logRef = useRef<HTMLDivElement>(null);
  const cmdRef = useRef<HTMLTextAreaElement>(null);
  const [modeloAtivo, setModeloAtivo] = useState("IA não ligada");
  const [palco3d, setPalco3d] = useState(false);
  // O holograma 3D é o recurso mais caro da tela: só monta depois do primeiro uso ou de alguns segundos ociosos.
  useEffect(() => {
    let feito = false;
    const ligar = () => {
      if (feito) return;
      feito = true;
      setPalco3d(true);
    };
    const t = setTimeout(ligar, 4000);
    const ev = ["pointerdown", "keydown", "touchstart"] as const;
    ev.forEach((e) => window.addEventListener(e, ligar, { once: true, passive: true }));
    return () => {
      clearTimeout(t);
      ev.forEach((e) => window.removeEventListener(e, ligar));
    };
  }, []);
  const [anexos, setAnexos] = useState<{ nome: string; texto: string }[]>([]);
  const arquivoRef = useRef<HTMLInputElement>(null);
  const [paleta, setPaleta] = useState(false);
  const [ajuda, setAjuda] = useState(false);
  const [secaoFabrica, setSecaoFabrica] = useState<Secao>("ideias");
  const [foco, setFoco] = useState<string | undefined>();
  const [recentes, setRecentes] = useState<string[]>([]);
  const [largura, setLargura] = useState<number | null>(null);
  const consoleRef = useRef<HTMLElement>(null);
  const [larguraReal, setLarguraReal] = useState(480);
  useEffect(() => {
    const el = consoleRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setLarguraReal(Math.round(el.getBoundingClientRect().width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const [visitadas, setVisitadas] = useState<Set<string>>(() => new Set());
  const m = MODE_MAP[mode];
  const scene: SceneId = isTool(tab) ? tab : mode;
  const [ultimaFerramenta, setUltimaFerramenta] = useState<Tab | null>(null);
  useEffect(() => {
    if (isTool(tab)) setUltimaFerramenta(tab);
  }, [tab]);
  // o roteiro enviado pela Fábrica vale só para a próxima visita ao editor de vídeo
  useEffect(() => {
    if (tab !== "midia") setLegendasPedido(undefined);
  }, [tab]);
  const abasConsole: [Tab, string][] = [
    ["chat", "Conversa"],
    ...(ultimaFerramenta ? ([[ultimaFerramenta, nomeDaAba(ultimaFerramenta) ?? TOOLS[ultimaFerramenta as keyof typeof TOOLS]?.nome ?? ultimaFerramenta]] as [Tab, string][]) : []),
    ["perfil", "Perfil"],
  ];
  const info = isTool(scene) ? { ...TOOLS[scene], id: scene } : { nome: m.nome, funcao: m.funcao, status: m.status, cor: m.cor, id: mode };

  /* carrega estado salvo (apenas no navegador) */
  useEffect(() => {
    const stored = loadChats();
    setState(load());
    setChats(Object.fromEntries(MODES.map((x) => [x.id, [...intro(x.id), ...(stored[x.id] ?? [])]])) as Record<ModeId, Msg[]>);
    setReady(true);
    if (location.hash === "#conexoes") {
      setTab("conexoes");
      history.replaceState(null, "", "/");
    }
  }, []);
  useEffect(() => {
    if (ready) save(state);
  }, [state, ready]);
  useEffect(() => {
    if (ready) saveChats(chats);
  }, [chats, ready]);

  useEffect(() => ligarFaiscas(), []);

  /* cofre: traz a versão de outro aparelho ao abrir e envia as mudanças daqui (cifradas), se estiver ligado */
  const restaurarCofre = useCallback((texto: string) => {
    const parsed = parseBackup(texto);
    if (!parsed) return false;
    setState(parsed.state);
    setChats(Object.fromEntries(MODES.map((x) => [x.id, [...intro(x.id), ...(parsed.chats[x.id] ?? [])]])) as Record<ModeId, Msg[]>);
    return true;
  }, []);
  const cofrePronto = useRef(false);
  useEffect(() => {
    if (!ready || !cofreAuto()) return;
    puxarCofre()
      .then((t) => {
        if (t && restaurarCofre(t)) setToast({ msg: "Sincronizado: trouxe as novidades do seu outro aparelho." });
      })
      .catch(() => {})
      .finally(() => (cofrePronto.current = true));
  }, [ready, restaurarCofre]);
  useEffect(() => {
    if (!ready || !cofrePronto.current || !cofreAuto()) return;
    const t = setTimeout(() => {
      enviarCofre(exportBackup(state, chats)).catch(async (e) => {
        if (!(e instanceof Conflito)) return;
        const remoto = await puxarCofre(true).catch(() => null);
        if (remoto && restaurarCofre(remoto)) setToast({ msg: "Outro aparelho mudou o cofre; fiquei com a versão mais nova." });
      });
    }, 20_000);
    return () => clearTimeout(t);
  }, [state, chats, ready, restaurarCofre]);
  const [note, setNote] = useState("");
  const [libFilter, setLibFilter] = useState<LibFilter>(LIB_DEFAULT);
  const [openBook, setOpenBook] = useState<string | undefined>();

  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" }));
    tick();
    const id = setInterval(tick, 20_000);
    return () => clearInterval(id);
  }, []);

  /* cronômetro de foco */
  useEffect(() => {
    if (!timer) return;
    const id = setInterval(() => {
      const r = Math.max(0, Math.round((timer.fim - Date.now()) / 1000));
      setResta(r);
      if (r === 0) {
        setTimer(null);
        setToast({ msg: "Foco encerrado. Levante, beba água e respire um minuto." });
      }
    }, 500);
    return () => clearInterval(id);
  }, [timer]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 9000);
    return () => clearTimeout(id);
  }, [toast]);

  const day = hoje();
  const missions = useMemo(() => missionsOf(state, day), [state, day]);
  const done = state.history[day] ?? [];
  const streak = streakOf(state);
  const lvl = levelOf(state.xp);
  const tarefasHoje = state.tarefas.filter((t) => t.data === day);
  const total = missions.length + tarefasHoje.length;
  const feitos = done.length + tarefasHoje.filter((t) => t.feito).length;
  const progress = total ? feitos / total : 0;

  /* operação dos agentes: verificações reais sobre os seus dados, refeitas a cada mudança e a cada minuto */
  const agoraMin = /^\d{2}:\d{2}$/.test(clock) ? toMin(clock) : 0;
  const op = useMemo(() => operar(state, day, agoraMin), [state, day, agoraMin]);
  useEffect(() => {
    ponte.atividades(op.atividades);
  }, [op]);
  const avisados = useRef(new Set<string>());
  useEffect(() => {
    if (!ready) return;
    const disp = new Set(dispensadosDe(state));
    // modo "agir": uma ação pequena e reversível por vez, sempre com aviso e Desfazer
    if (autonomiaDe(state) === "agir") {
      const alvo = op.relatorios.find((r) => r.pequeno && r.proposta && !disp.has(r.id));
      if (alvo?.proposta) {
        const quem = AGENTS[alvo.agente]?.name ?? alvo.agente;
        const desc = descreverProposta(alvo.proposta, state);
        const desfazer = dispensar(state, alvo.id);
        setState((s) => registrar(dispensar(aplicar(s, alvo.proposta!), alvo.id), `${quem} agiu sozinho: ${desc}`));
        setToast({ msg: `${quem} agiu: ${desc}.`, undo: desfazer });
        return;
      }
    }
    // avisos do navegador para decisões novas, só quando a aba está em segundo plano
    if (typeof Notification === "undefined" || Notification.permission !== "granted" || !document.hidden) return;
    for (const r of op.relatorios) {
      if (r.nivel === "info" || disp.has(r.id) || avisados.current.has(r.id)) continue;
      avisados.current.add(r.id);
      new Notification(`MAXIMUS · ${AGENTS[r.agente]?.name ?? r.agente}`, { body: `${r.titulo}: ${r.texto}`.slice(0, 180), tag: r.id });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [op, ready]);

  /* Relatório da manhã: na primeira abertura do dia, o MAXIMUS já chega com a análise, sem esperar pergunta. */
  const relatou = useRef(false);
  useEffect(() => {
    if (!ready || relatou.current) return;
    relatou.current = true;
    try {
      if (localStorage.getItem("maximus.relatorio") === day) return;
      localStorage.setItem("maximus.relatorio", day);
    } catch {
      return;
    }
    const disp = new Set(dispensadosDe(state));
    const pontos = op.relatorios.filter((r) => r.nivel !== "info" && !disp.has(r.id)).slice(0, 4);
    const brief = op.relatorios.find((r) => r.id.startsWith("briefing:"));
    const metas = state.goals.filter((g) => !g.feito).slice(0, 3);
    const h = new Date().getHours();
    const linhas = [
      `**${h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite"}${state.profile.nome ? `, ${state.profile.nome}` : ""}. Relatório da equipe:**`,
      brief ? `- ${brief.texto}` : "",
      ...pontos.map((r) => `- **${r.titulo}** (${AGENTS[r.agente]?.name ?? r.agente}): ${r.texto}`),
      metas.length ? `- **Metas em campo:** ${metas.map((g) => g.texto).join("; ")}.` : "- **Nenhuma meta aberta.** Sem alvo não há missão: diga a sua meta dos próximos 90 dias.",
      "",
      pontos.some((r) => r.proposta) ? "**Ordem do dia:** resolva as decisões no Império antes do meio-dia e execute a primeira tarefa sem negociar." : "**Ordem do dia:** escolha a tarefa que faz o dia valer a pena e comece por ela.",
    ].filter((x) => x !== "");
    setChats((c) => ({ ...c, jarvis: [...c.jarvis, { role: "assistant" as const, content: linhas.join("\n") }].slice(-40) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  const send = useCallback(
    async (text: string, forceMode?: ModeId, calado = false, memoriaExtra?: TrechoChat[]): Promise<string | undefined> => {
      const content = text.trim().slice(0, LIMITS.messageChars);
      if (!content || busy) return undefined;
      const mode = forceMode ?? modeNow;
      const current = chats[mode].filter((x) => !x.intro);
      const history: Msg[] = [...current, { role: "user", content }];
      setChats((c) => ({ ...c, [mode]: [...c[mode], { role: "user", content }] }));
      setInput("");
      setBusy(true);
      setTab("chat");

      const now = new Date();
      const agenda = state.tarefas
        .filter((t) => !t.feito && t.data >= day)
        .sort((a, b) => (a.data + (a.hora ?? "99:99")).localeCompare(b.data + (b.hora ?? "99:99")))
        .slice(0, 8)
        .map((t) => ({ texto: t.texto, data: t.data, ...(t.hora ? { hora: t.hora } : {}) }));
      const fuso = Intl.DateTimeFormat().resolvedOptions().timeZone;
      // Memória do usuário (documentos e páginas lidas): só segue se ele ligou a opção ou pediu "perguntar com isso".
      // Memória estruturada do Max: itens pessoais nunca seguem sozinhos; os demais só se a pergunta combinar.
      const doMax = paraPromptRecuperado(recuperarMem(podarExp(lerMem()), content, { leitor: escolherAgente(content, mode, state.agente), max: 3 }));
      const trechos = [...doMax.slice(0, 2), ...(memoriaExtra ?? memoriaParaChat(content))].slice(0, 4);
      if (trechos.length) setToast({ msg: `Memória: enviei ${trechos.length} trecho${trechos.length > 1 ? "s" : ""} seu${trechos.length > 1 ? "s" : ""} junto com esta pergunta.` });
      // Aprendizado: o que os traces deste aparelho ensinaram sobre qual modelo vai melhor em cada tarefa segue junto, para o roteador usar.
      const competenciaEnvio = competenciaParaEnvio(lerTraces());
      const t0 = Date.now();
      let traceInfo: { modelos: string[]; caiu: string[]; tarefa: ReturnType<typeof tarefaDoRotulo> } | null = null;
      const payload = {
        mode,
        messages: history.slice(-12).map(({ role, content }) => ({ role, content })),
        profile: state.profile,
        goals: state.goals.filter((g) => !g.feito).slice(0, 8).map((g) => ({ area: g.area, texto: g.texto })),
        agente: escolherAgente(content, mode, state.agente),
        agenda,
        ...(trechos.length ? { memoria: trechos } : {}),
        ...(competenciaEnvio ? { competencia: competenciaEnvio } : {}),
        ...(projetoParaEnvio(lerProjetosArmazenados()) ? { projeto: projetoParaEnvio(lerProjetosArmazenados()) } : {}),
        ...(fuso && /^[A-Za-z_/+\-0-9]{1,40}$/.test(fuso) ? { agora: { data: day, hora: hhmm(now), fuso } } : {}),
      };
      let reply: Msg;
      // A resposta chega em fluxo: o rascunho (e o raciocínio, se o provedor enviar) vão para "Como o MAXIMUS pensou"
      // e a versão final aparece aos poucos. O item da conversa é criado no primeiro evento e substituído no fim.
      const idx = chats[mode].length + 1;
      let criado = false;
      let raz = "";
      let rasc = "";
      let resp = "";
      let conselho = "";
      let vozes = 0;
      let trocasTxt = "";
      let usados = "";
      const pensou = () =>
        [usados && `**Quem respondeu (modelos reais)**\n${usados}`, trocasTxt && `**Fallback**\n${trocasTxt}`, conselho && `**Conselho de IAs**\n${conselho}`, raz && `**Raciocínio do modelo**\n${raz}`, rasc && rasc.trim() !== resp.trim() && `**Rascunho**\n${rasc}`].filter(Boolean).join("\n\n").slice(0, 4000);
      const mostra = () => {
        const m: Msg = { role: "assistant", content: resp.slice(0, 4000), tag: "llm", ...(pensou() ? { pensamento: pensou() } : {}) };
        setChats((c) => {
          const arr = [...c[mode]];
          if (criado) arr[idx] = m;
          else {
            arr.push(m);
            criado = true;
          }
          return { ...c, [mode]: arr };
        });
        setFluxo(true);
      };
      try {
        const data = await conversarEmFluxo(
          payload,
          {
            raciocinio: (t) => ((raz += t), mostra()),
            rascunho: (t) => ((rasc += t), mostra()),
            voz: (n, t) => ((conselho += `**${n}:** ${t.slice(0, 600)}\n\n`), (vozes += 1), setToast({ msg: `Conselho de IAs: ${vozes} ${vozes === 1 ? "respondeu" : "responderam"}…` }), mostra()),
            etapa: (e) => {
              if (e === "debate") setToast({ msg: "Os modelos estão lendo uns aos outros e revisando…" });
              else if (e === "sintese") setToast({ msg: "O juiz está escrevendo a resposta final…" });
              else if (e === "conselho") setToast({ msg: "Consultando o conselho de IAs…" });
            },
            resposta: (t) => ((resp += t), mostra()),
            troca: (t) => ((trocasTxt += `- ${t.de} falhou (${t.motivo || "sem resposta"}); assumiu ${t.para}\n`), setToast({ msg: `Um modelo caiu (${t.motivo || "sem resposta"}); ${t.para} assumiu.` }), mostra()),
            carregando: (f, t) => setToast({ msg: f < 1 ? `Carregando a IA do navegador… ${Math.round(f * 100)}%${/baix|fetch|download/i.test(t) ? " (baixando, só na primeira vez)" : ""}` : "IA do navegador pronta." }),
          },
        );
        if (data.source === "llm") traceInfo = { modelos: (data.modelos ?? []).filter((m) => !m.startsWith("tarefa")), caiu: (data.trocas ?? []).map((t) => t.de), tarefa: tarefaDoRotulo(data.tarefa) };
        if (data.modelos?.length) usados = data.modelos.map((m) => `- ${m}`).join("\n") + (data.tarefa ? `\n- tarefa: ${data.tarefa}` : "");
        reply = { role: "assistant", content: data.text, tag: data.flag ? "alerta" : data.source, ...(data.source === "llm" && pensou() ? { pensamento: pensou() } : {}) };
        setLink(data.source);
        if (data.aviso) setToast({ msg: data.aviso });
        if (data.profilePatch) setState((s) => ({ ...s, profile: mergeProfile(s.profile, data.profilePatch!) }));
      } catch {
        // Sem servidor? O cérebro local roda no próprio navegador.
        const out = think({ mode, profile: state.profile, messages: history.slice(-12), goals: payload.goals });
        reply = { role: "assistant", content: out.text, tag: out.flag ? "alerta" : "local" };
        setLink("local");
        if (out.profilePatch) setState((s) => ({ ...s, profile: mergeProfile(s.profile, out.profilePatch!) }));
      }
      setChats((c) => {
        const arr = [...c[mode]];
        if (criado) arr[idx] = reply;
        else arr.push(reply);
        return { ...c, [mode]: arr };
      });
      setFluxo(false);
      setBusy(false);
      // Trace: quem respondeu, em que tarefa, quanto demorou e se houve fallback (alimenta o Trace Analyzer e o roteamento).
      if (traceInfo) {
        try {
          const ti = traceInfo as NonNullable<typeof traceInfo>;
          gravarTraces(adicionarTrace(lerTraces(), { origem: "chat", tarefa: ti.tarefa, pedido: content, modelos: ti.modelos, caiu: ti.caiu, ferramentas: [], ms: Date.now() - t0, tok: { e: estimarTokens(content), s: estimarTokens(reply.content) }, auto: avaliarAutomatico({ pedido: content, resposta: reply.content }) }));
        } catch {
          /* sem armazenamento: a conversa segue */
        }
      }
      // Memória: grava o que vale lembrar desta troca (episódio, fato pedido, procedimento) e comprime o que está velho.
      try {
        const r = lembrarDaConversa(podarExp(lerMem()), content, reply.content);
        let itens = r.itens;
        if (itens.length > LIMITE_ITENS * 0.85) itens = comprimirMem(itens).itens;
        if (r.resultados.length) gravarMem(itens);
        if (r.resultados.some((x) => x.acao === "conflito")) setToast({ msg: "Memória: o que você disse contradiz algo guardado. Abra a memória do Max para escolher qual vale." });
        else if (r.resultados.some((x) => x.acao === "criada" && itens[0]?.origem.includes("pedido do dono"))) setToast({ msg: "Guardei isso na memória do Max." });
      } catch {
        /* memória indisponível neste navegador: a conversa segue normalmente */
      }
      if (state.voice && !calado) speech.speak(reply.content);
      return reply.content;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [busy, chats, modeNow, state.profile, state.goals, state.voice, state.tarefas, state.agente, day],
  );

  const setAtlasStable = useCallback((id: string | null) => setAtlas(id), []);
  const submitRef = useRef<(t: string) => void>(() => {});
  // A faixa de abas rola: mantém a aba ativa à vista.
  useEffect(() => {
    document.querySelector<HTMLElement>('.tabs [aria-selected="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [tab]);

  const speech = useSpeech((t) => submitRef.current(t));
  estadoRef.current = state;
  useRelogioRotinas(estadoRef, avisarRotina);

  /* ---------------------------------------------------------------- navegação por módulos */
  const irPara = useCallback((item: ItemNav) => {
    const a = item.alvo;
    if (a.tipo === "modo") {
      setMode(a.id);
      setTab("chat");
      setFoco(undefined);
    } else {
      setTab(a.id);
      if (a.secao) setSecaoFabrica(a.secao);
      setFoco(a.foco);
    }
    setRecentes((r) => registrarRecente(r, item.id));
  }, []);
  // retoma de onde parou (último destino e recentes), a menos que a URL peça outro
  useEffect(() => {
    const n = lerNav();
    setRecentes(n.recentes);
    const it = n.ultimo && location.hash !== "#conexoes" ? acharItem(n.ultimo)?.item : undefined;
    if (!it) return;
    const a = it.alvo;
    if (a.tipo === "modo") {
      setMode(a.id);
      setTab("chat");
    } else {
      setTab(a.id);
      if (a.secao) setSecaoFabrica(a.secao);
      setFoco(a.foco);
    }
  }, []);
  useEffect(() => {
    const c = lerConselho();
    const n = c ? membrosComChave(c).length : 0;
    setModeloAtivo(n > 1 ? `Conselho · ${n} modelos` : n === 1 ? `1 modelo · ${membrosComChave(c!)[0].m}` : link === "local" ? "IA local no navegador" : "IA não ligada");
  }, [tab, link]);
  const irModulo = useCallback((id: ModuloId) => irPara(MODULOS.find((m) => m.id === id)!.itens[0]), [irPara]);
  const ativoId = itemAtivo(mode, tab, secaoFabrica, foco);
  const moduloNow = moduloAtual(mode, tab, secaoFabrica);
  useEffect(() => {
    if (tab !== "conexoes") setFoco(undefined);
    setVisitadas((v) => (v.has(tab) ? v : new Set(v).add(tab)));
  }, [tab]);
  useEffect(() => {
    if (!ready) return;
    gravarNav({ ultimo: ativoId, recentes });
  }, [ativoId, recentes, ready]);
  // foco dentro de uma ferramenta (ex.: Conselho de IAs dentro de Conexões)
  useEffect(() => {
    if (!foco) return;
    const id = setTimeout(() => document.getElementById(foco)?.scrollIntoView({ block: "start", behavior: "smooth" }), 80);
    return () => clearTimeout(id);
  }, [foco, tab]);
  useAtalhos({
    paleta: () => setPaleta((p) => !p),
    ajuda: () => setAjuda(true),
    modulo: irModulo,
    compositor: () => {
      setTab("chat");
      setTimeout(() => cmdRef.current?.focus(), 30);
    },
  });
  // largura do painel de conversa: arrastável e persistida
  useEffect(() => {
    const salva = lerPainel();
    if (salva) setLargura(limitarPainel(salva, window.innerWidth));
  }, []);
  useEffect(() => {
    if (largura) document.documentElement.style.setProperty("--console", `${largura}px`);
  }, [largura]);
  const arrastarPainel = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const alvo = e.currentTarget;
    alvo.setPointerCapture(e.pointerId);
    const mover = (ev: PointerEvent) => setLargura(limitarPainel(window.innerWidth - ev.clientX, window.innerWidth));
    const soltar = (ev: PointerEvent) => {
      alvo.removeEventListener("pointermove", mover);
      alvo.removeEventListener("pointerup", soltar);
      gravarPainel(limitarPainel(window.innerWidth - ev.clientX, window.innerWidth));
    };
    alvo.addEventListener("pointermove", mover);
    alvo.addEventListener("pointerup", soltar);
  };
  const teclaPainel = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const atual = Math.round(e.currentTarget.parentElement?.getBoundingClientRect().width ?? 470);
    const passo = e.key === "ArrowLeft" ? 24 : e.key === "ArrowRight" ? -24 : 0;
    if (!passo && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const novo = limitarPainel(e.key === "Home" ? 9999 : e.key === "End" ? 0 : atual + passo, window.innerWidth);
    setLargura(novo);
    gravarPainel(novo);
  };

  /** Leva o usuário ao chat do modo certo e já envia a pergunta (usado por Laboratório, Biblioteca, Pesquisa e Aula). */
  const ask = (target: ModeId, text: string, trechos?: TrechoChat[]) => {
    setMode(target);
    setTab("chat");
    void send(text, target, false, trechos);
  };

  /* ---------------------------------------------------------------- linha de comando */
  const preview = useMemo(() => (input.trim() ? interpret(input) : null), [input]);

  // Roteador neural: com 4+ palavras e sem comando reconhecido, a rede lê a frase e sugere o assunto certo.
  useEffect(() => {
    const t = input.trim();
    if (preview || t.split(/\s+/).length < 4) {
      setSugestao(null);
      return;
    }
    const id = setTimeout(() => {
      garantirRoteador().then(
        (r) => {
          const x = r.rotear(t);
          setSugestao(x.confianca >= 0.6 && x.modo !== modeNow ? { modo: x.modo, conf: x.confianca } : null);
        },
        () => setSugestao(null),
      );
    }, 350);
    return () => clearTimeout(id);
  }, [input, preview, modeNow]);

  /** Executa uma ação. Devolve a mensagem de confirmação, ou null se não deu para executar (aí vai para a conversa). */
  const run = (a: Action): string | null => {
    const achar = (q: string, incluirFeitas: boolean) => {
      const nq = norm(q);
      const ws = nq.split(/\s+/).filter((w) => w.length > 2);
      return state.tarefas.find((t) => (incluirFeitas || !t.feito) && (norm(t.texto).includes(nq) || (ws.length > 0 && ws.every((w) => norm(t.texto).includes(w)))));
    };
    const snapshot = state;
    const ok = (msg: string, undo = true) => {
      setToast({ msg, undo: undo ? snapshot : undefined });
      return msg;
    };
    switch (a.kind) {
      case "addTask":
        setState((s) => addTask(s, a));
        return ok(`Tarefa adicionada: ${a.texto}${a.hora ? ` às ${a.hora}` : ""}.`);
      case "addGoal":
        setState((s) => addGoal(s, a.area, a.texto));
        return ok(`Meta criada: ${a.texto}.`);
      case "doneTask": {
        const t = achar(a.q, false);
        if (t) {
          setState((s) => toggleTask(s, t.id));
          return ok(`Concluída: ${t.texto}. +15 XP.`);
        }
        const mi = missions.find((x) => !done.includes(x.id) && norm(x.texto).includes(norm(a.q)));
        if (mi) {
          setState((s) => toggleMission(s, day, mi.id));
          return ok(`Missão concluída: ${mi.texto}. +10 XP.`);
        }
        return null;
      }
      case "removeTask": {
        const t = achar(a.q, true);
        if (!t) return null;
        setState((s) => removeTask(s, t.id));
        return ok(`Removida: ${t.texto}.`);
      }
      case "openTab":
        setTab(a.tab);
        return ok("", false);
      case "setMode":
        setMode(a.mode);
        setTab("chat");
        return ok(`Modo ${MODE_MAP[a.mode].nome}.`, false);
      case "timer":
        setTimer({ fim: Date.now() + a.min * 60_000 });
        setResta(a.min * 60);
        return ok(`Foco de ${a.min} min iniciado.`, false);
      case "stopTimer":
        setTimer(null);
        return ok("Foco cancelado.", false);
      case "agenda":
        setTab("hoje");
        return ok("", false);
      case "search":
        setAutoSearch((x) => ({ q: a.q, n: x.n + 1 }));
        setTab("pesquisa");
        return ok("", false);
      case "library":
        setAutoLib((x) => ({ q: a.q, n: x.n + 1 }));
        setTab("biblioteca");
        return ok("", false);
      case "aula": {
        const c = buscarCurso(a.q);
        setTab("aula");
        if (!c) {
          // tema livre: o professor monta a aula na hora
          setTemaCmd(a.q);
          return ok(`Montando uma aula sobre ${a.q}.`, false);
        }
        setCursoCmd(c.id);
        return ok(`Aula: ${c.titulo}.`, false);
      }
      case "estAdd": {
        if (state.estudio.length >= 40) return null;
        let o = state.estudio;
        for (let i = 0; i < a.n; i++) o = criar(o, { forma: a.forma, cor: a.cor, esc: a.esc, pos: a.pos ? [a.pos[0] + i * 1.4, a.esc ? a.esc * 0.5 : 0.5, a.pos[2]] : undefined });
        setState((s) => ({ ...s, estudio: o }));
        setTab("estudio");
        return ok(`Estúdio 3D: ${o.length - state.estudio.length} ${a.forma === "toro" ? "toro" : a.forma}${a.n > 1 && a.forma !== "toro" ? "s" : ""} criado${a.n > 1 ? "s" : ""}.`);
      }
      case "estMudar": {
        const r = mudar(state.estudio, a.alvo, { cor: a.cor, fator: a.fator, dir: a.dir });
        if (!r.n) return null;
        setState((s) => ({ ...s, estudio: r.objs }));
        setTab("estudio");
        return ok(`Estúdio 3D: ${r.n} ${r.n === 1 ? "objeto alterado" : "objetos alterados"}.`);
      }
      case "estRemover": {
        const r = remover(state.estudio, a.alvo);
        if (!r.n) return null;
        setState((s) => ({ ...s, estudio: r.objs }));
        setTab("estudio");
        return ok(`Estúdio 3D: ${r.n} ${r.n === 1 ? "objeto apagado" : "objetos apagados"}.`);
      }
      case "estIA":
        setTab("estudio");
        void gerarEstudio(a.desc, false).then((m) => setToast({ msg: m }));
        return ok("Pedindo o modelo à IA…", false);
      case "cerebro":
        setPedidoCerebro((x) => ({ tipo: a.tipo, texto: a.texto, n: (x?.n ?? 0) + 1 }));
        setTab("cerebro");
        return ok(a.tipo === "pensar" ? "Pensando na memória…" : "Indo aprender…", false);
      case "video":
        setPedidoVideo((x) => ({ texto: a.prompt, n: (x?.n ?? 0) + 1 }));
        setTab("midia");
        return ok("Pedindo o vídeo à IA…", false);
      case "imagem":
        void gerarImagem(a.prompt);
        return ok("Gerando a imagem…", false);
      case "estCasa":
        setState((s) => ({ ...s, estudio: casa() }));
        setTab("estudio");
        return ok("Estúdio 3D: casinha montada.");
      case "jarvis":
        setVoz(true);
        return ok("Modo voz ligado.", false);
      case "ordem": {
        if (!(a.agente in AGENTS)) return null;
        const ordem = novaOrdem(a.agente, a.pedido);
        const agora = new Date();
        setState((s) => inserirOrdem(s, ordem));
        setTab("imperio");
        void cumprirOrdem(a.agente, a.pedido, state, day, agora.getHours() * 60 + agora.getMinutes()).then((r) => {
          setState((s) => registrar(concluirOrdem(s, ordem.id, { status: "entregue", ...r }), `${AGENTS[a.agente].name} entregou: ${a.pedido}`.slice(0, 200)));
          setToast({ msg: `${AGENTS[a.agente].name} entregou: ${a.pedido.slice(0, 60)}.` });
        });
        return ok(`${AGENTS[a.agente].name} recebeu a ordem e já está trabalhando.`, false);
      }
      case "ligar": {
        pedirPermissaoDeAviso();
        mudarLigacoes((l) => agendarLigacao(l, a.quando));
        return ok(`Combinado: eu ligo ${rotuloLigacao(a.quando, new Date())}. Deixe o MAXIMUS aberto, pode ser em segundo plano.`, false);
      }
      case "cancelarLigacao": {
        const havia = lerLigacoes().length;
        mudarLigacoes(() => []);
        chamandoRef.current = null;
        setChamando(null);
        return ok(havia ? "Ligações canceladas." : "Não havia ligações agendadas.", false);
      }
      case "agente":
        if (!(a.id in AGENTS)) return null;
        setState((s) => ({ ...s, agente: a.id }));
        return ok(`Especialista: ${AGENTS[a.id].name}.`);
    }
  };

  /* ---- ligações: a fonte da verdade é o localStorage, então várias abas não se atropelam ---- */
  function mudarLigacoes(f: (l: Ligacao[]) => Ligacao[]) {
    guardarLigacoes(f(lerLigacoes()));
  }
  useEffect(() => {
    const tick = () => {
      const l = lerLigacoes();
      const atual = chamandoRef.current;
      if (atual) {
        if (!l.some((x) => x.id === atual.id)) {
          chamandoRef.current = null;
          setChamando(null); // outra aba atendeu ou cancelou
        }
        return;
      }
      const dev = ligacaoDevida(l, Date.now());
      if (dev) {
        chamandoRef.current = dev;
        setChamando(dev);
        avisarChamada();
      }
    };
    tick();
    const iv = setInterval(tick, 3000);
    return () => clearInterval(iv);
  }, []);
  const encerrarChamada = () => {
    chamandoRef.current = null;
    setChamando(null);
  };
  const atenderChamada = () => {
    const c = chamandoRef.current;
    if (!c) return;
    mudarLigacoes((l) => removerLigacao(l, c.id));
    encerrarChamada();
    setAbertura("Faça meu briefing de hoje.");
    setVoz(true);
  };
  const recusarChamada = () => {
    const c = chamandoRef.current;
    if (c) mudarLigacoes((l) => removerLigacao(l, c.id));
    encerrarChamada();
  };
  const adiarChamada = (minutos: number, aviso: string) => {
    const c = chamandoRef.current;
    if (!c) return;
    let adiou = false;
    mudarLigacoes((l) => {
      const r = adiarLigacao(l, c.id, minutos, Date.now());
      adiou = r.adiou;
      return r.lista;
    });
    encerrarChamada();
    setToast({ msg: adiou ? aviso : "Chamada perdida do MAXIMUS." });
  };

  const anexar = async (lista: FileList | null) => {
    for (const f of Array.from(lista ?? [])) {
      if (!/\.(txt|md|markdown|csv|tsv|json|xml|html?|[mc]?[jt]sx?|py|css|sql|ya?ml|log)$/i.test(f.name)) {
        setToast({ msg: `“${f.name}” não é um arquivo de texto ou código que eu consiga ler aqui.` });
        continue;
      }
      if (f.size > 500_000) {
        setToast({ msg: `“${f.name}” passa de 500 KB.` });
        continue;
      }
      const texto = (await f.text()).replace(/\u0000/g, "");
      setAnexos((a) => (a.length >= 3 ? a : [...a, { nome: f.name.slice(0, 80), texto }]));
    }
    if (arquivoRef.current) arquivoRef.current.value = "";
  };
  const submit = (raw: string) => {
    let text = raw.trim();
    if (!text && !anexos.length) return;
    if (anexos.length) {
      const livre = LIMITS.messageChars - text.length - anexos.length * 60;
      if (livre < 120 * anexos.length) {
        setToast({ msg: "A mensagem já ocupa quase todo o limite; encurte-a para anexar." });
        return;
      }
      const cota = Math.floor(livre / anexos.length);
      let cortou = false;
      const partes = anexos.map((a) => {
        const trecho = a.texto.slice(0, cota);
        if (a.texto.length > cota) cortou = true;
        return `\n\n[Anexo ${a.nome}${a.texto.length > cota ? `: trecho de ${trecho.length} de ${a.texto.length} caracteres` : ""}]\n${trecho}`;
      });
      text = (text || "Analise o anexo.") + partes.join("");
      if (cortou) setToast({ msg: `O limite da mensagem é ${LIMITS.messageChars} caracteres: enviei só o início dos anexos.` });
      setAnexos([]);
      setInput("");
      void send(text.slice(0, LIMITS.messageChars));
      return;
    }
    const it = interpret(text);
    if (it) {
      const msg = run(it.action);
      if (msg !== null) {
        setInput("");
        return;
      }
    }
    void send(text);
  };
  submitRef.current = submit;

  /** Estúdio 3D por IA: manda a descrição ao servidor e troca (ou acrescenta à) a cena. Devolve a mensagem para o usuário. */
  const gerarEstudio = async (desc: string, manter: boolean): Promise<string> => {
    try {
      const res = await fetch("/api/estudio", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ descricao: desc.trim().slice(0, 200) }), credentials: "same-origin" });
      const j = (await res.json().catch(() => ({}))) as { objetos?: unknown; error?: string };
      if (!res.ok) return j.error ?? "Não consegui gerar o modelo agora.";
      const novos = CenaSchema.safeParse(j.objetos);
      if (!novos.success || !novos.data.length) return "A IA devolveu uma cena que não consegui montar.";
      setState((s) => ({ ...s, estudio: (manter ? [...s.estudio, ...novos.data] : novos.data).slice(0, MAX_OBJS) }));
      return `Modelo gerado: ${novos.data.length} ${novos.data.length === 1 ? "objeto" : "objetos"}.`;
    } catch {
      return "Sem conexão com o servidor.";
    }
  };

  /** Imagem por IA: nada é guardado no navegador; a imagem vira um blob que é liberado ao fechar a janela. */
  const fecharImagem = () =>
    setImg((x) => {
      if (x?.src) URL.revokeObjectURL(x.src);
      return null;
    });
  const gerarImagem = async (prompt: string) => {
    setImg((x) => {
      if (x?.src) URL.revokeObjectURL(x.src);
      return { prompt, estado: "gerando" };
    });
    const falhou = (msg: string) => setImg((x) => (x && x.prompt === prompt ? { prompt, estado: "erro", msg } : x));
    try {
      const res = await fetch("/api/imagem", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ prompt: prompt.trim().slice(0, 400) }), credentials: "same-origin" });
      const j = (await res.json().catch(() => ({}))) as { mime?: string; b64?: string; error?: string };
      if (!res.ok) return falhou(j.error ?? "Não consegui gerar a imagem agora.");
      if (!j.b64 || !["image/png", "image/jpeg", "image/webp"].includes(j.mime ?? "") || !/^[A-Za-z0-9+/]+={0,2}$/.test(j.b64)) return falhou("A resposta do servidor não era uma imagem.");
      const bin = atob(j.b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const src = URL.createObjectURL(new Blob([bytes], { type: j.mime }));
      setImg((x) => {
        if (x && x.prompt === prompt) return { prompt, estado: "ok", src };
        URL.revokeObjectURL(src);
        return x;
      });
    } catch {
      falhou("Sem conexão com o servidor.");
    }
  };

  /** Usado pelo modo voz: executa comandos e conversa, e devolve o que deve ser falado. */
  const enviarVoz = async (texto: string): Promise<string | null> => {
    const it = interpret(texto);
    if (it) {
      const msg = run(it.action);
      if (msg !== null) return msg;
    }
    return (await send(texto, undefined, true)) ?? null;
  };

  useEffect(() => {
    const el = logRef.current;
    if (el) el.scrollTop = el.scrollHeight; // rola só o log (scrollIntoView rolaria a página inteira no celular)
  }, [chats, mode, tab, busy]);

  const entradasPaleta = useMemo<Entrada[]>(() => {
    const abrir: Entrada[] = MODULOS.flatMap((m) =>
      m.itens.map((i) => ({ id: i.id, grupo: m.nome, nome: i.nome, dica: i.dica, palavras: i.palavras, atalho: i === m.itens[0] ? `G ${m.tecla.toUpperCase()}` : undefined, executar: () => irPara(i) })),
    );
    const acoes: Entrada[] = [
      { id: "acao-voz", grupo: "Ações", nome: "Conversar por voz com o Max", dica: "Abre o modo voz", palavras: "microfone falar", executar: () => setVoz(true) },
      { id: "acao-ler", grupo: "Ações", nome: state.voice ? "Desligar leitura em voz alta" : "Ligar leitura em voz alta", dica: "Respostas faladas", palavras: "audio som", executar: () => setState((x) => ({ ...x, voice: !x.voice })) },
      { id: "acao-compor", grupo: "Ações", nome: "Ir para o campo de mensagem", atalho: "/", executar: () => { setTab("chat"); setTimeout(() => cmdRef.current?.focus(), 30); } },
      { id: "acao-ajuda", grupo: "Ações", nome: "Ver atalhos de teclado", atalho: "?", palavras: "ajuda teclas", executar: () => setAjuda(true) },
    ];
    return [...abrir, ...acoes];
  }, [irPara, state.voice]);
  const entradasRecentes = useMemo<Entrada[]>(() => recentes.map((id) => entradasPaleta.find((e) => e.id === id)).filter((e): e is Entrada => !!e).slice(0, 5), [recentes, entradasPaleta]);
  const dinamicasPaleta = useCallback(
    (q: string): Entrada[] => {
      const t = q.trim();
      if (t.length < 2) return [];
      const nq = norm(t);
      const achadas: Entrada[] = [];
      for (const md of MODES) {
        for (const [i, msg] of chats[md.id].entries()) {
          if (msg.intro || !norm(msg.content).includes(nq)) continue;
          const pos = norm(msg.content).indexOf(nq);
          const trecho = msg.content.slice(Math.max(0, pos - 24), pos + 56).replace(/\s+/g, " ");
          achadas.push({ id: `chat-${md.id}-${i}`, grupo: "Conversas", nome: `${md.nome}: …${trecho}…`, dica: msg.role === "user" ? "Você" : "Max", executar: () => { setMode(md.id); setTab("chat"); setFoco(undefined); } });
          if (achadas.length >= 5) break;
        }
        if (achadas.length >= 5) break;
      }
      return [...achadas, { id: "perguntar", grupo: "Perguntar", nome: `Perguntar ao Max: “${t.slice(0, 80)}”`, dica: "Envia como mensagem", executar: () => { setTab("chat"); void send(t, mode, false); } }];
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chats, mode],
  );

  const reduced = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const mmss = `${String(Math.floor(resta / 60)).padStart(2, "0")}:${String(resta % 60).padStart(2, "0")}`;

  return (
    <div className="app" ref={estilo({ "--accent": ACCENT, "--mode": info.cor })} data-mode={mode} data-scene={scene}>
      <div className="boot" aria-hidden="true">
        <span>MAXIMUS</span>
      </div>

      <div className="stage" aria-hidden={false}>
        {palco3d ? (
        <StageBoundary>
          <Stage perfil={perfilG} mode={scene} color={info.cor} streak={streak} progress={progress} reduced={Boolean(reduced)} atlas={tab === "lab" && atlas ? (ATLAS_MAP[atlas] ?? null) : null} onHover={setPeca} estudio={state.estudio} />
        </StageBoundary>
        ) : (
          <div className="stage-loading" role="status"><span className="emblema"><Emblema size={64} /></span></div>
        )}
        <i className="bracket tl" />
        <i className="bracket tr" />
        <i className="bracket bl" />
        <i className="bracket br" />
        <HudJarvis modo={info.nome} />
        <Holofote />
      </div>

      <BotaoEmergencia />

      <header className="topbar">
        <div className="brand">
          <span className="emblema"><Emblema size={38} /></span>
          <div>
            <h1>MAXIMUS</h1>
            <p>{info.status}</p>
          </div>
        </div>
        <div className="sys" role="status">
          {timer && (
            <span className="focus" aria-label={`Foco: faltam ${mmss}`}>
              foco <b>{mmss}</b>
            </span>
          )}
          <span className={`dot ${link}`} />
          <span>{link === "llm" ? "IA conectada" : link === "local" ? "Núcleo local" : "Pronto"}</span>
          {projetosX.itens.length > 0 && (
            <>
              <label className="sr-only" htmlFor="projeto-ativo">Projeto ativo</label>
              <select id="projeto-ativo" className="gfx" value={projetosX.ativo ?? ""} onChange={(e) => { const n = ativarProjeto(projetosX, e.target.value || null); if (salvarProjetosArmazenados(n)) setProjetosX(n); }} title="Projeto ativo: só as notas dele vão ao Max">
                <option value="">Sem projeto</option>
                {projetosX.itens.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
              </select>
            </>
          )}
          <label className="sr-only" htmlFor="perfil-grafico">Qualidade gráfica do 3D</label>
          <select id="perfil-grafico" className="gfx" value={perfilG} onChange={(e) => { if (ehPerfil(e.target.value)) { setPerfilG(e.target.value); salvarPerfil(e.target.value); } }} title="Qualidade gráfica do 3D (fica neste aparelho)">
            {PERFIS_IDS.map((id) => <option key={id} value={id}>{PERFIS[id].rotulo}</option>)}
          </select>
          <span className="clock">{clock}</span>
        </div>
      </header>

      <Trilho ativoId={ativoId} modulo={moduloNow} onIr={irPara} onBuscar={() => setPaleta(true)} />
      <Doca ativoId={ativoId} modulo={moduloNow} onIr={irPara} onModulo={irModulo} onBuscar={() => setPaleta(true)} />

      <section className="hero" aria-label={isTool(scene) ? info.nome : `Modo ${m.nome}`}>
        <h2 key={scene}>{info.nome}</h2>
        <p>{info.funcao}</p>
        <dl className="vitals">
          <div>
            <dt>Nível {lvl.nivel}</dt>
            <dd>
              <span className="bar" role="progressbar" aria-valuenow={lvl.dentro} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso do nível">
                <i ref={estilo({ width: `${lvl.dentro}%` })} />
              </span>
              {state.xp} XP
            </dd>
          </div>
          <div>
            <dt>Sequência</dt>
            <dd>
              <b>{streak}</b> {streak === 1 ? "dia" : "dias"}
            </dd>
          </div>
          <div>
            <dt>Hoje</dt>
            <dd className="today">
              <Ring value={progress} label={`${feitos} de ${total} itens concluídos hoje`}>
                {feitos}/{total}
              </Ring>
              itens
            </dd>
          </div>
        </dl>
      </section>

      <aside className="console" ref={consoleRef}>
        <div className="mx-redim" role="separator" aria-orientation="vertical" aria-label="Largura do painel de conversa. Use as setas esquerda e direita." aria-valuemin={PAINEL_MIN} aria-valuemax={900} aria-valuenow={larguraReal} tabIndex={0} onPointerDown={arrastarPainel} onKeyDown={teclaPainel} />
        <div className="tabs" role="tablist" aria-label="Painel">
          {abasConsole.map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`${tab === id ? "on" : ""} ${id === "perfil" ? "perfil" : ""}`} onClick={() => setTab(id)} title={label}>
              <TabIcon id={id} size={18} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="body">
          {tab === "chat" && (
            <div className="chat" role="tabpanel" data-pronto={ready ? "1" : "0"}>
              <AvisoIA onToast={(m) => setToast({ msg: m })} />
              <div className="log" ref={logRef} aria-live="polite" aria-relevant="additions">
                {chats[mode].map((x, i) => (
                  <article key={i} className={`msg ${x.role} ${x.tag === "alerta" ? "alerta" : ""}`}>
                    {x.pensamento && (
                      <details className="pensar">
                        <summary>{busy && fluxo && i === chats[mode].length - 1 ? "O MAXIMUS está pensando…" : "Como o MAXIMUS pensou"}</summary>
                        <div>
                          <Markdown text={x.pensamento} />
                          <p className="note">Rascunho e anotações do modelo antes da resposta final. Podem conter erros que a revisão corrigiu.</p>
                        </div>
                      </details>
                    )}
                    {x.content && <Markdown text={x.content} />}
                  </article>
                ))}
                {busy && !fluxo && (
                  <article className="msg assistant typing" aria-label="MAXIMUS está pensando">
                    <i /> <i /> <i />
                  </article>
                )}
                {chats[mode].length === 1 && !busy && (
                  <div className="starters">
                    {m.atalhos.map((a) => (
                      <button key={a} onClick={() => void send(a)}>
                        {a}
                      </button>
                    ))}
                    <div className="metodos-rapidos" aria-label="Métodos">
                      {METODOS.map((x) => (
                        <button key={x.id} type="button" onClick={() => setInput(`/${x.id} `)} title={x.quando}>
                          /{x.id}
                        </button>
                      ))}
                    </div>
                    {mode === "espiritualidade" && (
                      <details className="codigo-honra">
                        <summary>Código de honra</summary>
                        <ol>
                          {CODIGO.map((a) => (
                            <li key={a.titulo}>
                              <b>{a.titulo}.</b> {a.texto} <small>{a.ref}</small>
                            </li>
                          ))}
                        </ol>
                      </details>
                    )}
                    <p className="note">Dica: escreva comandos direto na barra abaixo. Ex.: “agende dentista amanhã às 14h”, “foco 25 minutos”, “abra a biblioteca”. Digite / para ver os métodos.</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "hoje" && (
            <Hoje
              state={state}
              onChange={(fn) => setState(fn)}
              hojeIso={day}
              agoraMin={new Date().getHours() * 60 + new Date().getMinutes()}
              extra={
                <><RotinaPainel state={state} onFalar={(t) => speech.speak(t)} /><MissionsPanel
                  missions={missions}
                  done={done}
                  onToggle={(id) => setState((s) => toggleMission(s, day, id))}
                  onAdd={(t) => setState((s) => addCustom(s, day, t))}
                  goals={state.goals}
                  onGoalAdd={(a, t) => setState((s) => addGoal(s, a, t))}
                  onGoalToggle={(id) => setState((s) => toggleGoal(s, id))}
                  onGoalRemove={(id) => setState((s) => removeGoal(s, id))}
                /></>
              }
            />
          )}

          {tab === "imperio" && (
            <ImperioPainel
              state={state}
              op={op}
              hojeIso={day}
              onChange={(fn) => setState(fn)}
              onFalar={(id) => {
                setState((s) => ({ ...s, agente: id }));
                setTab("chat");
              }}
              onAbrirFabrica={() => setTab("fabrica")}
            />
          )}

          {tab === "camera" && <Camera />}

          {tab === "aula" && <Aula state={state} onChange={(fn) => setState(fn)} onAsk={ask} hojeIso={day} cursoInicial={cursoCmd} temaInicial={temaCmd} speak={speech.speak} />}

          {tab === "estudio" && <Estudio objs={state.estudio} onChange={(o) => setState((s) => ({ ...s, estudio: o }))} onGerar={gerarEstudio} />}

          {tab === "lab" && <Lab profile={state.profile} roda={state.roda} onRoda={(a, v) => setState((s) => setRoda(s, a, v))} onAsk={ask} atlas={atlas} onAtlas={setAtlasStable} hover={peca} />}

          {visitadas.has("agente") && <Mantido ativo={tab === "agente"}><Agente /></Mantido>}

          {tab === "pesquisa" && (
            <Research
              mode={mode}
              chats={chats}
              goals={state.goals}
              onAsk={ask}
              auto={autoSearch}
              onOpenChat={(id) => {
                setMode(id);
                setTab("chat");
              }}
              onOpenBook={(id) => {
                setOpenBook(id);
                setLibFilter({ ...LIB_DEFAULT, q: "" });
                setTab("biblioteca");
              }}
            />
          )}

          {tab === "midia" && <Midia pedidoVideo={pedidoVideo} legendasPedido={legendasPedido} />}

          {visitadas.has("fabrica") && (
            <Mantido ativo={tab === "fabrica"}>
            <Fabrica
              secao={secaoFabrica}
              onSecao={setSecaoFabrica}
              onEditarVideo={(linhas) => {
                setLegendasPedido((x) => ({ linhas, n: (x?.n ?? 0) + 1 }));
                setTab("midia");
              }}
            />
            </Mantido>
          )}

          {tab === "cerebro" && <Cerebro pedido={pedidoCerebro} onAsk={ask} modoAtual={mode} onMode={setMode} />}

          {tab === "biblioteca" && (
            <Library filter={libFilter} onFilter={setLibFilter} favoritos={state.favoritos} onFav={(id) => setState((s) => toggleFavorito(s, id))} onAsk={ask} openId={openBook} auto={autoLib} />
          )}

          {tab === "cripto" && <Cripto />}
          {tab === "nucleo" && <Nucleo />}

          {tab === "conexoes" && (
            <Conexoes
              backup={() => exportBackup(state, chats)}
              restaurar={restaurarCofre}
              onToast={(msg) => setToast({ msg })}
            />
          )}

          {tab === "perfil" && (
            <ProfilePanel
              profile={state.profile}
              onChange={(p) => setState((s) => ({ ...s, profile: p }))}
              note={note}
              onExport={() => {
                const url = URL.createObjectURL(new Blob([exportBackup(state, chats)], { type: "application/json" }));
                const a = document.createElement("a");
                a.href = url;
                a.download = `maximus-backup-${hoje()}.json`;
                a.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
                setNote("Backup baixado. Guarde o arquivo em local seguro: ele contém suas conversas.");
              }}
              onImport={async (file) => {
                if (file.size > 2_000_000) return setNote("Arquivo grande demais para ser um backup do MAXIMUS.");
                const parsed = parseBackup(await file.text());
                if (!parsed) return setNote("Arquivo inválido: não é um backup do MAXIMUS ou está corrompido. Nada foi alterado.");
                setState(parsed.state);
                setChats(Object.fromEntries(MODES.map((x) => [x.id, [...intro(x.id), ...(parsed.chats[x.id] ?? [])]])) as Record<ModeId, Msg[]>);
                setNote("Backup restaurado.");
              }}
              onWipe={() => {
                wipe();
                setState(emptyState());
                setChats(Object.fromEntries(MODES.map((x) => [x.id, intro(x.id)])) as Record<ModeId, Msg[]>);
              }}
            />
          )}
        </div>

        {toast && toast.msg && (
          <div className="toast" role="status">
            <span>{toast.msg}</span>
            {toast.undo && (
              <button
                onClick={() => {
                  setState(toast.undo!);
                  setToast(null);
                }}
              >
                Desfazer
              </button>
            )}
          </div>
        )}

        <form
          className="cmd"
          onSubmit={(e) => {
            e.preventDefault();
            submit(input);
          }}
        >
          {/^\/[\p{L}]*$/u.test(input) && (
            <ul className="metodos" aria-label="Métodos">
              {METODOS.filter((x) => x.id.startsWith(input.slice(1).toLowerCase())).map((x) => (
                <li key={x.id}>
                  <button type="button" onClick={() => setInput(`/${x.id} `)}>
                    <b>/{x.id}</b> {x.nome}
                    <small>{x.quando}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className={`cmd-read ${preview ? "on" : ""}`} aria-live="polite">
            {input.trim() ? (
              preview ? (
                <>Entendi: <b>{preview.preview}</b></>
              ) : (
                <>
                  Vai para o MAXIMUS · {m.nome}
                  {sugestao && (
                    <>
                      {" "}
                      <button type="button" className="sugestao" onClick={() => setMode(sugestao.modo)} title="Trocar de modo">
                        A rede neural acha que é {MODE_MAP[sugestao.modo].nome} ({Math.round(sugestao.conf * 100)}%). Trocar
                      </button>
                    </>
                  )}
                </>
              )
            ) : (
              <>Escreva o que quer fazer, em português.</>
            )}
          </p>
          <div className="cmd-row">
            <textarea
              ref={cmdRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  submit(input);
                }
              }}
              maxLength={LIMITS.messageChars}
              rows={1}
              placeholder="Ex.: agende treino sexta 18h, ou / para métodos"
              aria-label="Comando ou mensagem"
            />
            <button type="button" className="icon conversar" onClick={() => setVoz(true)} aria-label="Conversar por voz com o MAXIMUS" title="Conversar por voz">
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <defs>
                  <linearGradient id="g-conv" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#fbe7b2" />
                    <stop offset="0.55" stopColor="#d9b064" />
                    <stop offset="1" stopColor="#8a6428" />
                  </linearGradient>
                </defs>
                <path d="M12 3.6c-4.9 0-8.6 3.2-8.6 7.3 0 2.3 1.2 4.3 3.1 5.6l-.7 3.5 3.8-2.1c.8.2 1.6.3 2.4.3 4.9 0 8.6-3.2 8.6-7.3S16.9 3.6 12 3.6z" fill="url(#g-conv)" />
                <path d="M8.6 10.9v.6M10.8 9.4v3.6M13.2 8.6v5.2M15.4 10v2.4" stroke="#1a140a" strokeWidth="1.5" strokeLinecap="round" />
              </svg>
            </button>
            {speech.supported && (
              <button type="button" className={`icon ditar ${speech.listening ? "rec" : ""}`} onClick={speech.toggle} aria-pressed={speech.listening} aria-label={speech.listening ? "Parar de ouvir" : "Ditar mensagem"} title={speech.listening ? "Parar de ouvir" : "Ditar mensagem"}>
                <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                  <defs>
                    <linearGradient id="g-mic" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0" stopColor="#8a6428" />
                      <stop offset="0.45" stopColor="#fbe7b2" />
                      <stop offset="1" stopColor="#a87d36" />
                    </linearGradient>
                  </defs>
                  <rect x="8.6" y="2.6" width="6.8" height="11.8" rx="3.4" fill="url(#g-mic)" />
                  <path d="M9.6 6.4h4.8M9.6 8.6h4.8M9.6 10.8h4.8" stroke="#1a140a" strokeWidth="0.9" opacity="0.55" />
                  <path d="M5.8 11.4a6.2 6.2 0 0 0 12.4 0M12 17.6v3M9 20.8h6" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                </svg>
              </button>
            )}
            <button type="submit" className={`send seta ${preview ? "cmdmode" : ""}`} disabled={busy || (!input.trim() && !anexos.length)} aria-label={preview ? "Executar" : "Enviar"} title={preview ? "Executar comando" : "Enviar mensagem"}>
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
              </svg>
            </button>
          </div>
          {anexos.length > 0 && (
            <ul className="mx-anexos" aria-label="Anexos desta mensagem">
              {anexos.map((a) => (
                <li key={a.nome}>
                  <span>{a.nome}</span>
                  <button type="button" aria-label={`Remover anexo ${a.nome}`} onClick={() => setAnexos((x) => x.filter((y) => y !== a))}>×</button>
                </li>
              ))}
            </ul>
          )}
          <div className="cmd-opts">
            <input ref={arquivoRef} type="file" multiple hidden accept=".txt,.md,.markdown,.csv,.tsv,.json,.xml,.html,.htm,.js,.jsx,.ts,.tsx,.mjs,.cjs,.py,.css,.sql,.yml,.yaml,.log" onChange={(e) => void anexar(e.target.files)} aria-label="Escolher arquivos de texto para anexar" />
            <button type="button" className="mx-modelo" onClick={() => arquivoRef.current?.click()} title="Anexar texto ou código (até 3 arquivos). O arquivo é lido neste aparelho; o trecho entra na mensagem.">
              Anexar
            </button>
            <button type="button" className="mx-modelo mx-modelo-ia" onClick={() => irPara(acharItem("aba-conexoes-conselho-ia")!.item)} title="Escolher os modelos no Conselho de IAs">
              <span className="mx-modelo-pt" aria-hidden="true" />
              {modeloAtivo}
            </button>
            <label className="voice">
              <input
                type="checkbox"
                checked={state.voice}
                onChange={(e) => {
                  setState((s) => ({ ...s, voice: e.target.checked }));
                  if (!e.target.checked) speech.stopSpeaking();
                }}
              />
              Ler em voz alta
            </label>
          </div>
        </form>
      </aside>
      <Paleta aberta={paleta} onFechar={() => setPaleta(false)} estaticas={entradasPaleta} recentes={entradasRecentes} dinamicas={dinamicasPaleta} />
      <AjudaAtalhos aberta={ajuda} onFechar={() => setAjuda(false)} />
      {img && <ImagemIA img={img} onClose={fecharImagem} onRetry={() => void gerarImagem(img.prompt)} />}
      {voz && (
        <JarvisVoz
          key={abertura ?? "voz"}
          onClose={() => {
            setVoz(false);
            setAbertura(undefined);
          }}
          enviar={enviarVoz}
          cor={info.cor}
          reduced={Boolean(reduced)}
          abertura={abertura}
        />
      )}
      {chamando && (
        <Chamada
          adiavel={chamando.adiamentos < MAX_ADIAMENTOS}
          onAtender={atenderChamada}
          onRecusar={recusarChamada}
          onAdiar={() => adiarChamada(10, "Ligo de novo em 10 minutos.")}
          onPerdida={() => adiarChamada(5, "Chamada perdida. Tento de novo em 5 minutos.")}
        />
      )}
    </div>
  );
}

/** Mantém o módulo montado (só oculto) para preservar o que o usuário estava fazendo ao trocar de módulo. */
function Mantido({ ativo, children }: { ativo: boolean; children: React.ReactNode }) {
  return (
    <div className="mantido" hidden={!ativo}>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------------ painéis */
function MissionsPanel({
  missions,
  done,
  onToggle,
  onAdd,
  goals,
  onGoalAdd,
  onGoalToggle,
  onGoalRemove,
}: {
  missions: { id: string; texto: string; area: string }[];
  done: string[];
  onToggle: (id: string) => void;
  onAdd: (t: string) => void;
  goals: StoredGoal[];
  onGoalAdd: (area: string, t: string) => void;
  onGoalToggle: (id: string) => void;
  onGoalRemove: (id: string) => void;
}) {
  const [t, setT] = useState("");
  const [g, setG] = useState("");
  const [area, setArea] = useState<string>(GOAL_AREAS[0]);
  return (
    <div className="sub">
      <h3 className="sec">Missões do dia</h3>
      <p className="lead">Cada missão concluída vale 10 XP. Falhar um dia não zera nada: volte no seguinte.</p>
      <ul className="missions">
        {missions.map((x) => (
          <li key={x.id}>
            <label>
              <input type="checkbox" checked={done.includes(x.id)} onChange={() => onToggle(x.id)} />
              <span className="check" aria-hidden="true" />
              <span className="txt">{x.texto}</span>
              <small>{x.area}</small>
            </label>
          </li>
        ))}
      </ul>
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          onAdd(t);
          setT("");
        }}
      >
        <input value={t} onChange={(e) => setT(e.target.value)} maxLength={90} placeholder="Adicionar uma meta para hoje" aria-label="Nova missão" />
        <button type="submit" disabled={!t.trim()}>
          Adicionar
        </button>
      </form>

      <h3 className="sec">Metas</h3>
      <p className="lead">Metas de médio prazo. O MAXIMUS usa as abertas para orientar os conselhos. Concluir uma vale 30 XP.</p>
      {goals.length === 0 ? (
        <p className="empty">Nenhuma meta ainda. Escreva uma abaixo, por exemplo: &quot;Correr 5 km sem parar até março&quot;.</p>
      ) : (
        <ul className="missions goals">
          {goals.map((x) => (
            <li key={x.id}>
              <label>
                <input type="checkbox" checked={x.feito} onChange={() => onGoalToggle(x.id)} />
                <span className="check" aria-hidden="true" />
                <span className="txt">{x.texto}</span>
                <small>{x.area}</small>
              </label>
              <button className="rm" onClick={() => onGoalRemove(x.id)} aria-label={`Remover meta: ${x.texto}`}>
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <form
        className="add goal-add"
        onSubmit={(e) => {
          e.preventDefault();
          onGoalAdd(area, g);
          setG("");
        }}
      >
        <select value={area} onChange={(e) => setArea(e.target.value)} aria-label="Área da meta">
          {GOAL_AREAS.map((a) => (
            <option key={a}>{a}</option>
          ))}
        </select>
        <input value={g} onChange={(e) => setG(e.target.value)} maxLength={90} placeholder="Nova meta" aria-label="Nova meta" />
        <button type="submit" disabled={!g.trim()}>
          Adicionar
        </button>
      </form>
    </div>
  );
}

function ProfilePanel({
  profile,
  onChange,
  onWipe,
  onExport,
  onImport,
  note,
  extra,
}: {
  extra?: React.ReactNode;
  profile: Profile;
  onChange: (p: Profile) => void;
  onWipe: () => void;
  onExport: () => void;
  onImport: (f: File) => void | Promise<void>;
  note: string;
}) {
  const set = (patch: Partial<Profile>) => onChange(mergeProfile(profile, patch));
  const numField = (k: "idade" | "pesoKg" | "alturaCm", label: string, unit: string, min: number, max: number) => (
    <label className="field">
      <span>{label}</span>
      <div>
        <input
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          value={profile[k] ?? ""}
          onChange={(e) => {
            const v = e.target.value === "" ? undefined : Number(e.target.value);
            const next = { ...profile } as Record<string, unknown>;
            if (v === undefined) delete next[k];
            else if (Number.isFinite(v) && v >= min && v <= max) next[k] = v;
            else return;
            onChange(next as Profile);
          }}
        />
        <em>{unit}</em>
      </div>
    </label>
  );

  const full = profile.pesoKg && profile.alturaCm && profile.idade && profile.sexo;
  const tmb = full ? calc.tmb(profile as Required<Pick<Profile, "pesoKg" | "alturaCm" | "idade" | "sexo">>) : null;
  const gasto = tmb ? calc.gastoTotal(tmb, profile.atividade ?? "leve") : null;
  const imc = profile.pesoKg && profile.alturaCm ? calc.imc(profile.pesoKg, profile.alturaCm) : null;

  return (
    <div className="panel" role="tabpanel">
      <p className="lead">Quanto mais o MAXIMUS souber, mais preciso fica o plano. Tudo fica salvo apenas neste navegador.</p>
      <div className="form">
        <label className="field wide">
          <span>Como devo te chamar?</span>
          <input
            maxLength={LIMITS.profileField}
            value={profile.nome ?? ""}
            onChange={(e) => set({ nome: e.target.value || undefined })}
            autoComplete="off"
          />
        </label>
        <label className="field wide">
          <span>Objetivo principal</span>
          <input maxLength={120} value={profile.objetivo ?? ""} onChange={(e) => set({ objetivo: e.target.value || undefined })} placeholder="Ex.: ganhar massa e dormir melhor" autoComplete="off" />
        </label>
        {numField("idade", "Idade", "anos", 10, 110)}
        {numField("pesoKg", "Peso", "kg", 25, 400)}
        {numField("alturaCm", "Altura", "cm", 100, 250)}
        <label className="field">
          <span>Sexo biológico</span>
          <select value={profile.sexo ?? ""} onChange={(e) => set({ sexo: (e.target.value || undefined) as Profile["sexo"] })}>
            <option value="">Não informar</option>
            <option value="m">Masculino</option>
            <option value="f">Feminino</option>
          </select>
        </label>
        <label className="field wide">
          <span>Nível de atividade</span>
          <select value={profile.atividade ?? ""} onChange={(e) => set({ atividade: (e.target.value || undefined) as Profile["atividade"] })}>
            <option value="">Não informar</option>
            <option value="sedentario">Sedentário</option>
            <option value="leve">Leve (1 a 3 treinos por semana)</option>
            <option value="moderado">Moderado (3 a 5 treinos)</option>
            <option value="intenso">Intenso (6 ou mais)</option>
          </select>
        </label>
      </div>

      <dl className="readouts">
        <div>
          <dt>IMC</dt>
          <dd>{imc ? `${imc.valor} · ${imc.faixa}` : "—"}</dd>
        </div>
        <div>
          <dt>Metabolismo basal</dt>
          <dd>{tmb ? `${tmb} kcal` : "—"}</dd>
        </div>
        <div>
          <dt>Gasto diário</dt>
          <dd>{gasto ? `${gasto} kcal` : "—"}</dd>
        </div>
        <div>
          <dt>Água por dia</dt>
          <dd>{profile.pesoKg ? `${calc.aguaLitros(profile.pesoKg)} L` : "—"}</dd>
        </div>
      </dl>
      <p className="note">Estimativas educativas. Não substituem avaliação de médico, nutricionista ou educador físico.</p>
      <div className="backup">
        <button onClick={onExport}>Exportar meus dados</button>
        <label className="file">
          Importar backup
          <input
            type="file"
            accept="application/json,.json"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void onImport(f);
            }}
          />
        </label>
      </div>
      {note && (
        <p className="note" role="status">
          {note}
        </p>
      )}
      <button className="danger" onClick={() => confirm("Apagar perfil, missões, metas, XP e conversas deste navegador?") && onWipe()}>
        Apagar meus dados
      </button>
      {extra}
    </div>
  );
}
