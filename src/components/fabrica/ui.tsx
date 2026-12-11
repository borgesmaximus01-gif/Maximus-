"use client";

import { createContext, useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { iaDisponivel, pedirIA } from "@/lib/fabrica/cliente";
import type { Tarefa } from "@/lib/fabrica/ia";

/** Resumo do Estudo de conteúdo, entregue pela Fábrica a todo botão de IA (vazio quando não há estudo ou ele foi desligado). */
export const ReferenciasContext = createContext("");

/** Peças comuns da Fábrica: campo de formulário, baixar arquivo, copiar e botão que pede texto à IA. */

type CampoProps = {
  rotulo: string;
  valor: string | number;
  aoMudar: (v: string) => void;
  tipo?: "text" | "number" | "date";
  area?: boolean | number;
  max?: number;
  min?: number;
  passo?: number;
  largo?: boolean;
  dica?: string;
  lista?: readonly string[];
};

export function Campo({ rotulo, valor, aoMudar, tipo = "text", area, max, min, passo, largo, dica, lista }: CampoProps) {
  const id = useId();
  return (
    <label className={`field${largo || area ? " wide" : ""}`} htmlFor={id}>
      <span>{rotulo}</span>
      {lista ? (
        <select id={id} value={String(valor)} onChange={(e) => aoMudar(e.target.value)}>
          {lista.map((x) => (
            <option key={x} value={x}>
              {x}
            </option>
          ))}
        </select>
      ) : area ? (
        <textarea id={id} rows={typeof area === "number" ? area : 4} maxLength={max} value={String(valor)} placeholder={dica} onChange={(e) => aoMudar(e.target.value)} />
      ) : (
        <input id={id} type={tipo} value={valor} maxLength={tipo === "text" ? max : undefined} min={min} max={tipo === "number" ? max : undefined} step={passo} placeholder={dica} onChange={(e) => aoMudar(e.target.value)} />
      )}
    </label>
  );
}

/** Número de um campo de texto: vazio vira 0 e fora do limite é cortado, para o estado nunca guardar NaN. */
export const numero = (v: string, min: number, max: number) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
};

export function baixar(nome: string, conteudo: string | Uint8Array | Blob, mime: string) {
  const blob = conteudo instanceof Blob ? conteudo : new Blob([conteudo as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const l = document.createElement("a");
  l.href = url;
  l.download = nome;
  l.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/** Copia para a área de transferência; sem permissão do navegador, devolve false. */
export async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    return false;
  }
}

export function BotaoCopiar({ texto, rotulo = "Copiar", onAviso }: { texto: string; rotulo?: string; onAviso?: (m: string) => void }) {
  const [ok, setOk] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (t.current && clearTimeout(t.current)), []);
  return (
    <button
      type="button"
      className="ask peq"
      disabled={!texto.trim()}
      onClick={async () => {
        const feito = await copiar(texto);
        setOk(feito);
        onAviso?.(feito ? "Copiado." : "O navegador não deixou copiar. Selecione o texto e copie à mão.");
        if (t.current) clearTimeout(t.current);
        t.current = setTimeout(() => setOk(false), 1600);
      }}
    >
      {ok ? "Copiado" : rotulo}
    </button>
  );
}

/**
 * Botão que pede um texto à IA do usuário (Conselho de IAs ou cérebro único). Sem IA configurada ele fica desligado e diz como ligar.
 * Mostra o andamento, deixa cancelar e mostra o erro da IA com as palavras dela.
 */
export function BotaoIA({ tarefa, dados, rotulo, aoTexto, desligado }: { tarefa: Tarefa; dados: () => Record<string, string>; rotulo: string; aoTexto: (t: string) => void; desligado?: boolean }) {
  const [ia, setIa] = useState(false);
  const [espera, setEspera] = useState(false);
  const [erro, setErro] = useState("");
  const referencias = useContext(ReferenciasContext);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => {
    setIa(iaDisponivel());
    return () => ctrl.current?.abort();
  }, []);
  const pedir = async () => {
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setErro("");
    setEspera(true);
    const r = await pedirIA(tarefa, referencias ? { ...dados(), referencias } : dados(), c.signal);
    if (c.signal.aborted) return setEspera(false);
    setEspera(false);
    if (r.ok) aoTexto(r.texto);
    else setErro(r.erro);
  };
  return (
    <span className="bia">
      {espera ? (
        <button type="button" className="ask peq" onClick={() => ctrl.current?.abort()}>
          Cancelar
        </button>
      ) : (
        <button type="button" className="ask peq ia" onClick={() => void pedir()} disabled={!ia || desligado} title={ia ? undefined : "Configure a IA em Conexões → Conselho de IAs"}>
          {rotulo}
        </button>
      )}
      {espera && (
        <span className="note" role="status">
          Escrevendo…
        </span>
      )}
      {!ia && !espera && <span className="note">Sem IA configurada: use o modelo pronto.</span>}
      {erro && (
        <span className="note erro" role="alert">
          {erro}
        </span>
      )}
    </span>
  );
}

export function Bloco({ titulo, ajuda, children, acoes }: { titulo: string; ajuda?: string; children: ReactNode; acoes?: ReactNode }) {
  return (
    <section className="fab-bloco" aria-label={titulo}>
      <header>
        <h3>{titulo}</h3>
        {acoes && <div className="row">{acoes}</div>}
      </header>
      {ajuda && <p className="note">{ajuda}</p>}
      {children}
    </section>
  );
}

export const ids = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
