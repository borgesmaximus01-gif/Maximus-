"use client";

import { IDIOMAS, detectarIdioma, escolherVoz, lerIdiomaVoz } from "./idiomaVoz";
import { useCallback, useEffect, useRef, useState } from "react";

export type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onspeechstart?: (() => void) | null;
  onspeechend?: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort?: () => void;
};
export type RecCtor = new () => Rec;

/** Construtor do reconhecimento de voz do navegador, se existir. */
export function vozCtor(): RecCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

/** Voz em português: ditado (Web Speech API) e leitura das respostas (speechSynthesis). Tudo no navegador. */
export function useSpeech(onText: (t: string) => void) {
  const [listening, setListening] = useState(false);
  const [supported, setSupported] = useState(false);
  const rec = useRef<Rec | null>(null);
  const cb = useRef(onText);
  cb.current = onText;

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
    setSupported(Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      rec.current?.stop();
      window.speechSynthesis?.cancel();
    };
  }, []);

  const toggle = useCallback(() => {
    if (!listening) interromperFala(); // interrupção natural: ao começar a ouvir você, o Max cala
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new C();
    r.lang = IDIOMAS[lerIdiomaVoz()];
    r.interimResults = false;
    r.continuous = false;
    r.onresult = (e) => {
      const t = e.results[0]?.[0]?.transcript;
      if (t) cb.current(t);
    };
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  }, [listening]);

  const speak = useCallback((text: string) => {
    const s = window.speechSynthesis;
    if (!s) return;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/[*_#`>-]/g, " ").slice(0, 700));
    const idioma = detectarIdioma(text);
    u.lang = IDIOMAS[idioma];
    u.rate = 1.04;
    const v = escolherVoz(s.getVoices(), idioma);
    if (v) u.voice = v;
    s.speak(u);
  }, []);

  const stopSpeaking = useCallback(() => window.speechSynthesis?.cancel(), []);

  return { listening, supported, toggle, speak, stopSpeaking };
}

/** Interrupção natural: cala a voz do Max na hora (usado quando você começa a falar ou envia outra mensagem). Devolve se havia fala em curso. */
export function interromperFala(g: { speechSynthesis?: { speaking: boolean; cancel: () => void } } = globalThis as never): boolean {
  const s = g.speechSynthesis;
  if (!s) return false;
  const falava = s.speaking;
  s.cancel();
  return falava;
}
