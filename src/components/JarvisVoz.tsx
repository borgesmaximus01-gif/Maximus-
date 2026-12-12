"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import { vozCtor, type Rec } from "@/lib/useSpeech";
import { paraFala } from "@/lib/fala";
import { falarNeural } from "@/lib/voz/neural";
import { LINGUAS, lerPrefs, salvarPrefs, vozesDaLingua, type Lingua, type Prefs, type VozInfo } from "@/lib/vozes";
import type { EstadoVoz } from "./JarvisCore";
import { Emblema } from "./Emblema";
import Markdown from "./Markdown";

const Core = dynamic(() => import("./JarvisCore"), { ssr: false, loading: () => null });

const ROTULO: Record<EstadoVoz, string> = { ouvindo: "Ouvindo", pensando: "Pensando", falando: "Falando", parado: "Em espera" };
const SAIR = /^(?:sair|encerrar|encerra|fechar|fecha|desligar|desliga|tchau|chega por hoje)(?:\s+(?:o\s+)?(?:modo\s+)?(?:voz|jarvis|conversa))?$/;

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[.!?,;]/g, "").trim();

type Props = {
  onClose: () => void;
  /** Recebe o que o usuário disse. Devolve o que o MAXIMUS deve falar (confirmação de comando ou resposta), ou null. */
  enviar: (texto: string) => Promise<string | null>;
  cor: string;
  reduced: boolean;
  /** Primeira fala do usuário enviada sem aparecer na tela (ex.: o briefing quando você atende uma ligação). */
  abertura?: string;
};

/**
 * Modo Jarvis: conversa por voz em tela cheia. Ouve, pensa, fala e volta a ouvir.
 * Reconhecimento e fala são do próprio navegador (Web Speech API); nada de áudio passa pelo servidor do MAXIMUS.
 * Sem microfone ou sem suporte, a caixa de texto continua funcionando.
 */
export default function JarvisVoz({ onClose, enviar, cor, reduced, abertura }: Props) {
  const [estado, setEstado] = useState<EstadoVoz>("parado");
  const [ouvido, setOuvido] = useState("");
  const [resposta, setResposta] = useState("");
  const [aviso, setAviso] = useState("");
  const [texto, setTexto] = useState("");
  const [suporte] = useState(() => Boolean(vozCtor()));
  const [prefs, setPrefs] = useState<Prefs>(() => lerPrefs());
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const [vozes, setVozes] = useState<VozInfo[]>([]);
  const fala = useRef<{ parar: () => void } | null>(null);
  const vivo = useRef(true);
  const rec = useRef<Rec | null>(null);
  const falhas = useRef(0);
  const nivel = useRef(0);
  const enviarRef = useRef(enviar);
  enviarRef.current = enviar;
  const raiz = useRef<HTMLDivElement>(null);
  const fechar = useRef<HTMLButtonElement>(null);
  const ouvirRef = useRef<(durante?: boolean) => void>(() => {});

  const parar = useCallback(() => {
    const r = rec.current;
    rec.current = null;
    if (r) {
      r.onresult = r.onend = r.onerror = null;
      try {
        r.abort ? r.abort() : r.stop();
      } catch {}
    }
    fala.current?.parar();
    fala.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  /** As vozes do navegador chegam depois da página: atualiza a lista quando aparecerem. */
  useEffect(() => {
    const s = window.speechSynthesis;
    if (!s) return;
    const ler = () => setVozes(s.getVoices());
    ler();
    s.addEventListener?.("voiceschanged", ler);
    return () => s.removeEventListener?.("voiceschanged", ler);
  }, []);

  const falar = useCallback((txt: string, fim: () => void) => {
    const fala1 = paraFala(txt);
    if (!window.speechSynthesis || !fala1) return fim();
    setEstado("falando");
    // Com fones, o microfone fica aberto durante a fala: se você falar por cima, o MAXIMUS cala e passa a ouvir.
    if (prefsRef.current.interromper && vozCtor()) ouvirRef.current(true);
    fala.current = falarNeural(
      fala1,
      prefsRef.current,
      () => {
        fala.current = null;
        if (!vivo.current) return;
        if (rec.current && (rec.current as { __durante?: boolean }).__durante) pararRec();
        fim();
      },
      () => {
        nivel.current = 1;
      },
    );
  }, []);

  const pararRec = () => {
    const r = rec.current;
    rec.current = null;
    if (r) {
      r.onresult = r.onend = r.onerror = null;
      try {
        r.abort ? r.abort() : r.stop();
      } catch {}
    }
  };

  const processar = useCallback(
    async (dito: string, oculto = false) => {
      const limpo = dito.trim().slice(0, 600);
      if (!limpo) return ouvirRef.current();
      if (!oculto) setOuvido(limpo);
      setAviso("");
      if (SAIR.test(sem(limpo))) return onClose();
      setEstado("pensando");
      let r: string | null = null;
      try {
        r = await enviarRef.current(limpo);
      } catch {
        r = "Tive um problema para responder. Tente de novo.";
      }
      if (!vivo.current) return;
      if (!r) return ouvirRef.current();
      setResposta(r);
      falar(r, () => ouvirRef.current());
    },
    [falar, onClose],
  );

  const ouvir = useCallback((durante = false) => {
    if (!vivo.current) return;
    const C = vozCtor();
    if (!C) {
      setEstado("parado");
      return;
    }
    const r = new C();
    r.lang = prefsRef.current.lingua;
    (r as Rec & { __durante?: boolean }).__durante = durante;
    r.interimResults = true;
    r.continuous = false;
    let final = "";
    r.onspeechstart = () => {
      nivel.current = 1;
    };
    r.onresult = (e) => {
      nivel.current = 1;
      if (durante && fala.current) {
        // interrupção por voz: cala a fala e segue ouvindo o que você diz
        fala.current.parar();
        fala.current = null;
        durante = false;
        setEstado("ouvindo");
      }
      let t = "";
      let ok = false;
      for (let i = 0; i < e.results.length; i++) {
        t += e.results[i]?.[0]?.transcript ?? "";
        ok = Boolean(e.results[i]?.isFinal);
      }
      setOuvido(t);
      if (ok) final = t;
    };
    r.onerror = (e) => {
      if (e?.error === "not-allowed" || e?.error === "service-not-allowed") {
        falhas.current = 99;
        setAviso("O navegador bloqueou o microfone. Libere o acesso no cadeado do endereço ou digite abaixo.");
      }
    };
    r.onend = () => {
      if (rec.current !== r) return;
      rec.current = null;
      if (!vivo.current) return;
      if (durante) return; // ninguém falou por cima: a fala segue e o microfone volta quando ela acabar
      if (final) {
        falhas.current = 0;
        void processar(final);
      } else if (falhas.current < 6) {
        falhas.current++;
        setTimeout(() => vivo.current && !rec.current && ouvirRef.current(), 350);
      } else {
        setEstado("parado");
        setAviso((a) => a || "Não ouvi nada. Toque em Falar para tentar de novo ou digite abaixo.");
      }
    };
    rec.current = r;
    if (!durante) setEstado("ouvindo");
    try {
      r.start();
    } catch {
      rec.current = null;
      setEstado("parado");
    }
  }, [processar]);
  ouvirRef.current = ouvir;

  useEffect(() => {
    vivo.current = true;
    if (abertura) void processar(abertura, true);
    else if (suporte) ouvir();
    else setAviso("Este navegador não tem reconhecimento de voz. Digite abaixo: o MAXIMUS responde em voz alta.");
    fechar.current?.focus();
    return () => {
      vivo.current = false;
      parar();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const falarAgora = () => {
    parar();
    falhas.current = 0;
    setAviso("");
    ouvir();
  };

  const tecla = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || !raiz.current) return;
    const itens = Array.from(raiz.current.querySelectorAll<HTMLElement>("button:not([disabled]), input"));
    if (!itens.length) return;
    const a = document.activeElement as HTMLElement | null;
    const i = a ? itens.indexOf(a) : -1;
    const prox = e.shiftKey ? (i <= 0 ? itens.length - 1 : i - 1) : i === itens.length - 1 ? 0 : i + 1;
    e.preventDefault();
    itens[prox].focus();
  };

  return (
    <div className="jv" ref={raiz} role="dialog" aria-modal="true" aria-label="Modo Jarvis: conversa por voz" onKeyDown={tecla} data-estado={estado}>
      <div className="jv-cena">
        <Core estado={estado} nivel={nivel} cor={cor} reduced={reduced} />
      </div>
      <header className="jv-topo">
        <span className="jv-marca">
          <Emblema size={28} />
          <b>MAXIMUS</b>
        </span>
        <span className="jv-estado" role="status">
          <i aria-hidden="true" />
          {ROTULO[estado]}
        </span>
        <button type="button" className="jv-fechar" ref={fechar} onClick={onClose}>
          Sair do modo voz
        </button>
      </header>
      <section className="jv-fala" aria-live="polite" aria-label="Transcrição da conversa">
        {ouvido && (
          <p className="jv-eu">
            <span>Você</span>
            {ouvido}
          </p>
        )}
        {resposta && (
          <div className="jv-max">
            <span>Maximus</span>
            <Markdown text={resposta} />
          </div>
        )}
        {!ouvido && !resposta && <p className="jv-dica">Fale com naturalidade. Diga “sair” para encerrar.</p>}
        {aviso && (
          <p className="jv-aviso" role="alert">
            {aviso}
          </p>
        )}
      </section>
      <details className="jv-ajustes">
        <summary>Ajustar a voz</summary>
        <div className="jv-ajustes-grade">
          <label>
            Idioma
            <select value={prefs.lingua} onChange={(e) => { const p = { ...prefs, lingua: e.target.value as Lingua, voz: undefined }; setPrefs(p); salvarPrefs(p); }}>
              {LINGUAS.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
            </select>
          </label>
          <label>
            Voz
            <select value={prefs.voz ?? ""} onChange={(e) => { const p = { ...prefs, voz: e.target.value || undefined }; setPrefs(p); salvarPrefs(p); }}>
              <option value="">Melhor disponível (automática)</option>
              {vozesDaLingua(vozes, prefs.lingua).map((v) => <option key={v.name} value={v.name}>{v.name}</option>)}
            </select>
          </label>
          <label>
            Timbre
            <select value={prefs.genero} onChange={(e) => { const p = { ...prefs, genero: e.target.value as Prefs["genero"], voz: undefined }; setPrefs(p); salvarPrefs(p); }}>
              <option value="auto">Automático</option>
              <option value="f">Feminino</option>
              <option value="m">Masculino</option>
            </select>
          </label>
          <label>
            Velocidade {prefs.taxa.toFixed(2)}
            <input type="range" min={0.7} max={1.4} step={0.05} value={prefs.taxa} onChange={(e) => { const p = { ...prefs, taxa: Number(e.target.value) }; setPrefs(p); salvarPrefs(p); }} />
          </label>
          <label className="marca">
            <input type="checkbox" checked={prefs.interromper} onChange={(e) => { const p = { ...prefs, interromper: e.target.checked }; setPrefs(p); salvarPrefs(p); }} /> Estou de fones: posso interromper falando por cima
          </label>
          <button type="button" className="jv-btn" onClick={() => { parar(); falar("Olá, eu sou o Maximus. Assim é a minha voz.", () => {}); }}>Testar voz</button>
        </div>
        {vozes.length > 0 && vozesDaLingua(vozes, prefs.lingua).length === 0 && <p className="jv-aviso">Este aparelho não tem voz neste idioma. Instale uma nas configurações de voz do sistema.</p>}
        <p className="jv-dica">Dica: no Edge (Windows) as vozes “Natural” e no Chrome as “Google” soam bem mais naturais e são grátis.</p>
      </details>
      <form
        className="jv-form"
        onSubmit={(e) => {
          e.preventDefault();
          const t = texto.trim();
          if (!t) return;
          setTexto("");
          parar();
          void processar(t);
        }}
      >
        {suporte && (
          <button type="button" className="jv-btn" onClick={estado === "falando" ? () => { fala.current?.parar(); fala.current = null; ouvirRef.current(); } : falarAgora} disabled={estado === "pensando"}>
            {estado === "falando" ? "Interromper" : estado === "ouvindo" ? "Reiniciar escuta" : "Falar"}
          </button>
        )}
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={600} placeholder="Ou digite aqui" aria-label="Digitar em vez de falar" autoComplete="off" />
        <button type="submit" className="jv-btn" disabled={!texto.trim() || estado === "pensando"}>
          Enviar
        </button>
      </form>
    </div>
  );
}
