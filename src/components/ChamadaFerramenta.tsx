"use client";

import type { CSSProperties } from "react";
import { ToolCallCard, ToolCallGroup, type ToolCallCardProps, type ToolCallGroupProps } from "./externos/affectui/tool-call-card";

/*
 * Chamada de ferramenta de um agente (nome, resumo, estado, argumentos e resultado) com a identidade do MAXIMUS:
 * fundo obsidiana, linhas e destaque dourados. O componente base (affectUI, MIT) lê variáveis --aui-*;
 * aqui só as apontamos para a paleta do MAXIMUS. Nenhuma regra global é alterada.
 *
 * Ainda não está ligado a nenhuma tela: o lugar natural é a lista de passos de `Agente.tsx`, que existe na PR #8.
 * Ligar aqui causaria conflito com essa PR; veja docs/AVALIACAO-REFERENCIAS.md.
 */

const TEMA = {
  "--aui-ink": "var(--text)",
  "--aui-muted": "var(--dim)",
  "--aui-surface": "var(--panel-solid)",
  "--aui-border": "var(--line)",
  "--aui-subtle": "rgba(230, 187, 90, 0.06)",
  "--aui-danger": "var(--danger)",
  "--aui-red": "#e0566c",
  "--aui-warning": "var(--gold)",
  "--aui-teal": "var(--pale)",
  "--aui-focus": "var(--accent)",
  "--aui-radius": "2px",
} as CSSProperties;

export function ChamadaFerramenta(props: ToolCallCardProps) {
  return (
    <div data-theme="dark" style={TEMA}>
      <ToolCallCard {...props} />
    </div>
  );
}

export function GrupoChamadas(props: ToolCallGroupProps) {
  return (
    <div data-theme="dark" style={TEMA}>
      <ToolCallGroup {...props} />
    </div>
  );
}
