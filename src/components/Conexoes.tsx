"use client";

import { useEffect, useState } from "react";

/**
 * Conexões: o que o MAXIMUS já alcança e o que depende de você ligar.
 * Nada aqui finge estar conectado: cada item diz o estado real e o que falta.
 */
type Evento = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const LISTA: { nome: string; estado: "ativo" | "falta" | "planejado"; texto: string }[] = [
  { nome: "Notícias do mundo", estado: "ativo", texto: "Manchetes de cinco fontes públicas de linhas diferentes, na aba Império (Knight). Sem login." },
  { nome: "Wikipédia e páginas da web", estado: "ativo", texto: "Leitura segura de páginas que você pedir, no Cérebro." },
  { nome: "Spotify", estado: "planejado", texto: "Exige um app no Spotify for Developers e login OAuth seu; controlar a música pede conta Premium. Quando você criar o app, o MAXIMUS conecta." },
  { nome: "WhatsApp", estado: "planejado", texto: "Exige a plataforma oficial do WhatsApp Business (Meta), número verificado e modelos aprovados. Mensagens só sairiam com sua confirmação." },
  { nome: "Ligações", estado: "planejado", texto: "Exige um provedor de telefonia pago por minuto. Desligado para não gerar cobrança sem você decidir." },
  { nome: "Ligar o computador por voz", estado: "falta", texto: "O navegador não envia o sinal de rede (Wake-on-LAN). Precisa de um aparelho sempre ligado na sua rede, como um Raspberry Pi, para receber o comando." },
];

export default function Conexoes() {
  const [evento, setEvento] = useState<Evento | null>(null);
  const [instalado, setInstalado] = useState(false);
  useEffect(() => {
    const pega = (e: Event) => {
      e.preventDefault();
      setEvento(e as Evento);
    };
    const ok = () => setInstalado(true);
    window.addEventListener("beforeinstallprompt", pega);
    window.addEventListener("appinstalled", ok);
    setInstalado(window.matchMedia?.("(display-mode: standalone)").matches ?? false);
    return () => {
      window.removeEventListener("beforeinstallprompt", pega);
      window.removeEventListener("appinstalled", ok);
    };
  }, []);
  return (
    <section className="conexoes">
      <h3 className="sec">Conexões</h3>
      <div className="conexao">
        <b>App no computador e no celular</b>
        {instalado ? (
          <p>Instalado. O MAXIMUS abre em janela própria.</p>
        ) : evento ? (
          <button
            className="ask"
            onClick={async () => {
              await evento.prompt();
              setEvento(null);
            }}
          >
            Instalar o MAXIMUS
          </button>
        ) : (
          <p>No Chrome ou Edge: menu do navegador, “Instalar MAXIMUS”. No celular: “Adicionar à tela inicial”.</p>
        )}
      </div>
      <ul className="ledger">
        {LISTA.map((c) => (
          <li key={c.nome} className={`conexao ${c.estado}`}>
            <div className="ledger-head">
              <strong>{c.nome}</strong>
              <small>{c.estado === "ativo" ? "Ativo" : c.estado === "falta" ? "Depende de um aparelho seu" : "Planejado: precisa da sua conta"}</small>
              <p>{c.texto}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
