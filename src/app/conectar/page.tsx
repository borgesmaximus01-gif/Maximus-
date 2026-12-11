"use client";

import { useEffect, useState } from "react";
import { conferirEstado } from "@/lib/conexoes";
import { concluirSpotify } from "@/lib/spotify";
import { concluirGoogle, lerRetornoGoogle } from "@/lib/google";

/** Retorno dos logins (Spotify e Google). Confere o estado, guarda o token neste navegador e volta ao MAXIMUS. */
export default function Conectar() {
  const [msg, setMsg] = useState("Concluindo a conexão…");
  useEffect(() => {
    (async () => {
      const q = new URLSearchParams(location.search);
      const g = lerRetornoGoogle(location.hash);
      history.replaceState(null, "", "/conectar");
      try {
        if (q.get("error")) throw new Error("Você cancelou ou o serviço recusou o login.");
        if (g) {
          if (conferirEstado(g.estado) !== "google") throw new Error("Retorno de login que não começou aqui. Nada foi salvo.");
          concluirGoogle(g.access, g.expira);
        } else {
          const servico = conferirEstado(q.get("state"));
          const code = q.get("code");
          if (servico !== "spotify" || !code || !/^[\w.\-~]{10,1024}$/.test(code)) throw new Error("Retorno de login que não começou aqui. Nada foi salvo.");
          await concluirSpotify(code);
        }
        setMsg("Conectado. Voltando ao MAXIMUS…");
        location.replace("/#conexoes");
      } catch (e) {
        setMsg((e as Error).message);
      }
    })();
  }, []);
  return (
    <main className="conectar">
      <p role="status">{msg}</p>
      <a href="/#conexoes">Voltar ao MAXIMUS</a>
    </main>
  );
}
