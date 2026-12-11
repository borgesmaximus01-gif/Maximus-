import { useSyncExternalStore } from "react";
import type { Atividade } from "./operacao";

/**
 * Ponte entre o motor de operação (React) e a torre 3D (laço de quadros do three.js):
 * a cena lê o estado dentro do useFrame sem re-renderizar; o painel assina pelo hook.
 */
type Estado = { atividades: Record<string, Atividade>; selecionado: string | null; sobre: string | null };
let estado: Estado = { atividades: {}, selecionado: null, sobre: null };
const subs = new Set<() => void>();
const avisa = () => subs.forEach((f) => f());

export const ponte = {
  get: () => estado,
  atividades(a: Record<string, Atividade>) {
    estado = { ...estado, atividades: a };
    avisa();
  },
  selecionar(id: string | null) {
    if (estado.selecionado === id) return;
    estado = { ...estado, selecionado: id };
    avisa();
  },
  sobre(id: string | null) {
    if (estado.sobre === id) return;
    estado = { ...estado, sobre: id };
    avisa();
  },
  subscribe(f: () => void) {
    subs.add(f);
    return () => {
      subs.delete(f);
    };
  },
};

const vazio: Estado = { atividades: {}, selecionado: null, sobre: null };
export const usePonte = () => useSyncExternalStore(ponte.subscribe, ponte.get, () => vazio);
