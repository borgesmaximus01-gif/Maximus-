"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { paraFala } from "./fala";
import { lerPrefs } from "./vozes";
import { falarNeural } from "./voz/neural";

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
    const w = window as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
    const C = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!C) return;
    if (listening) {
      rec.current?.stop();
      return;
    }
    const r = new C();
    r.lang = lerPrefs().lingua;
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

  const fala = useRef<{ parar: () => void } | null>(null);
  const speak = useCallback((text: string) => {
    fala.current?.parar();
    fala.current = falarNeural(paraFala(text), lerPrefs(), () => {
      fala.current = null;
    });
  }, []);

  const stopSpeaking = useCallback(() => {
    fala.current?.parar();
    fala.current = null;
    window.speechSynthesis?.cancel();
  }, []);

  return { listening, supported, toggle, speak, stopSpeaking };
}
