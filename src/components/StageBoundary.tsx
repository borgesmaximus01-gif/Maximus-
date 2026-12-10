"use client";

import { Component, type ReactNode } from "react";
import { Emblema } from "./Emblema";

/** Se o 3D falhar (sem WebGL, GPU bloqueada, memória), o resto do MAXIMUS continua funcionando. */
export default class StageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("MAXIMUS: modelo 3D indisponível.", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="stage-fallback" role="status">
        <span className="emblema"><Emblema size={64} /></span>
        <p>Não consegui iniciar o holograma 3D neste navegador. O MAXIMUS continua funcionando normalmente: converse pelo painel ao lado.</p>
      </div>
    );
  }
}
