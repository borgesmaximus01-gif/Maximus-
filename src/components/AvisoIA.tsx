"use client";

import { useEffect, useState } from "react";
import { comIaAberta, lerConselho, salvarConselho, temIA } from "@/lib/conselho";
import { lerLocal } from "@/lib/llmlocal";

const CHAVE_AUTO = "maximus.ia.auto.v1";

/**
 * Nada de pedir chave ao dono. O servidor já monta o conselho com as chaves do ambiente (Vercel) quando existem; no navegador, se
 * nenhuma IA estiver ligada, liga sozinho a IA aberta (sem chave), uma única vez: quem remover depois em Conexões não é religado à força.
 * Só aparece um aviso discreto se o navegador não permitir guardar a configuração.
 */
export default function AvisoIA({ onToast }: { onConexoes?: () => void; onToast: (m: string) => void }) {
  const [indisponivel, setIndisponivel] = useState(false);
  useEffect(() => {
    if (temIA() || lerLocal()) return;
    try {
      if (localStorage.getItem(CHAVE_AUTO)) return;
      localStorage.setItem(CHAVE_AUTO, "1");
    } catch {
      setIndisponivel(true);
      return;
    }
    if (salvarConselho(comIaAberta(lerConselho()))) onToast("IA aberta ligada automaticamente.");
    else setIndisponivel(true);
  }, [onToast]);
  if (!indisponivel) return null;
  return (
    <aside className="aviso-ia" role="note" aria-label="IA indisponível">
      <p>IA indisponível neste navegador (não foi possível guardar a configuração). Contas e planos prontos seguem funcionando.</p>
    </aside>
  );
}
