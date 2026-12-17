"use client";

import { useCallback, useEffect, useState } from "react";
import { aprovarPc, auditoriaPc, estadoPc, executarPc, lerCredMotor, pararPc, proporPc, recusarPc, retomarPc, type EstadoPc, type ItemAuditoria } from "@/lib/motorLocal";

/**
 * O Max no seu computador, pelo motor local. O escopo (pastas e comandos) é escrito por VOCÊ no arquivo de configuração do motor;
 * esta tela não consegue ampliá-lo. Ler/listar é livre dentro das pastas; escrever e executar só com o seu "Aprovar", uma ação por vez.
 * “PARAR” interrompe tudo na hora. Nada aqui é simulado: sem motor pareado, mostra indisponível.
 */
export const EVENTO_PC = "maximus:pc";

export default function ComputadorPainel() {
  const [est, setEst] = useState<EstadoPc | null>(null);
  const [aud, setAud] = useState<ItemAuditoria[]>([]);
  const [saida, setSaida] = useState("");
  const [imagem, setImagem] = useState("");
  const [msg, setMsg] = useState("");
  const [tipo, setTipo] = useState<"listar" | "ler" | "escrever" | "executar" | "tela_ver" | "tela_clicar" | "tela_digitar" | "tela_tecla">("listar");
  const [indice, setIndice] = useState(0);

  const atualizar = useCallback(async () => {
    const c = lerCredMotor();
    if (!c) return setEst(null);
    try {
      setEst(await estadoPc(c));
      setAud((await auditoriaPc(c)).slice(-8).reverse());
    } catch (e) {
      setEst(null);
      setMsg((e as Error).message === "Failed to fetch" ? "Motor não encontrado neste computador." : (e as Error).message);
    }
  }, []);
  useEffect(() => {
    void atualizar();
    const t = setInterval(() => void atualizar(), 3000);
    return () => clearInterval(t);
  }, [atualizar]);

  const rodar = useCallback(async (f: (c: NonNullable<ReturnType<typeof lerCredMotor>>) => Promise<unknown>) => {
    const c = lerCredMotor();
    if (!c) return;
    setMsg("");
    try {
      await f(c);
    } catch (e) {
      setMsg((e as Error).message);
    }
    void atualizar();
  }, [atualizar]);

  const propor = useCallback((p: Parameters<typeof proporPc>[1]) => rodar(async (c) => {
    const r = await proporPc(c, p);
    if (r.livre) setSaida(r.itens ? r.itens.join("\n") : (r.texto ?? ""));
    else setSaida("");
  }), [rodar]);

  // O Max (pelo chat) pode PROPOR; quem decide é você neste painel.
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d && (d.tipo === "listar" || d.tipo === "ler") && typeof d.caminho === "string") void propor({ tipo: d.tipo, caminho: d.caminho.slice(0, 300) });
    };
    window.addEventListener(EVENTO_PC, h);
    return () => window.removeEventListener(EVENTO_PC, h);
  }, [propor]);

  const ativo = !!est && (est.ocupado || est.pendentes.length > 0);
  return (
    <article className={`cartao-conexao ${est ? "ligado" : "desligado"}`} aria-label="Max no computador">
      <header>
        <h3>Max no seu computador</h3>
        <span className="selo" role="status">{!est ? "Indisponível" : est.parado ? "PARADO" : est.ocupado ? "Executando…" : ativo ? "Aguardando sua aprovação" : "Ocioso"}</span>
      </header>
      {!est ? (
        <p>Precisa do motor local pareado (card acima). {msg}</p>
      ) : (
        <>
          <p>
            Escopo definido por você no arquivo do motor: {est.pastas.length ? <>pastas <code>{est.pastas.join(", ")}</code></> : <strong>nenhuma pasta liberada (tudo negado)</strong>}; {est.comandos.length} comando(s) liberado(s). Ler e listar são livres nessas pastas (arquivos de segredo, como .env e chaves, são sempre recusados). Escrever e executar só com o seu Aprovar, um por vez.
          </p>
          <div className="linha-form">
            <button type="button" className="ask" onClick={() => void rodar((c) => pararPc(c))} aria-label="Parar tudo agora">PARAR TUDO</button>
            {est.parado && <button type="button" className="ask" onClick={() => void rodar((c) => retomarPc(c))}>Retomar</button>}
          </div>
          <form className="linha-form" onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const caminho = String(f.get("caminho") ?? "").trim();
            if (tipo === "tela_ver") void propor({ tipo });
            else if (tipo === "tela_clicar") void propor({ tipo, x: Number(f.get("x")), y: Number(f.get("y")) });
            else if (tipo === "tela_digitar") void propor({ tipo, texto: String(f.get("texto") ?? "") });
            else if (tipo === "tela_tecla") void propor({ tipo, teclas: String(f.get("teclas") ?? "") });
            else if (tipo === "executar") void propor({ tipo, comando: est.comandos[indice] ?? [] });
            else if (tipo === "escrever") void propor({ tipo, caminho, conteudo: String(f.get("conteudo") ?? "") });
            else void propor({ tipo, caminho: caminho || "." });
          }}>
            <label htmlFor="pc-tipo">Ação</label>
            <select id="pc-tipo" value={tipo} onChange={(e) => setTipo(e.target.value as typeof tipo)}>
              <option value="listar">listar pasta</option>
              <option value="ler">ler arquivo</option>
              <option value="escrever">escrever arquivo (pede aprovação)</option>
              <option value="executar">executar comando liberado (pede aprovação)</option>
              {est.tela && <option value="tela_ver">ver a tela (pede aprovação)</option>}
              {est.tela && <option value="tela_clicar">clicar na tela (pede aprovação)</option>}
              {est.tela && <option value="tela_digitar">digitar na janela em foco (pede aprovação)</option>}
              {est.tela && <option value="tela_tecla">pressionar teclas (pede aprovação)</option>}
            </select>
            {tipo === "tela_clicar" ? (
              <>
                <input name="x" type="number" aria-label="Posição X" min={0} required />
                <input name="y" type="number" aria-label="Posição Y" min={0} required />
              </>
            ) : tipo === "tela_digitar" ? (
              <input name="texto" aria-label="Texto a digitar" maxLength={500} required />
            ) : tipo === "tela_tecla" ? (
              <input name="teclas" aria-label="Teclas (ex.: ctrl+s)" maxLength={20} required />
            ) : tipo === "tela_ver" ? null : tipo === "executar" ? (
              <select aria-label="Comando liberado" value={indice} onChange={(e) => setIndice(Number(e.target.value))}>
                {est.comandos.map((c, i) => <option key={c.join(" ")} value={i}>{c.join(" ")}</option>)}
              </select>
            ) : (
              <input name="caminho" aria-label="Caminho" placeholder="caminho dentro da pasta liberada" maxLength={300} />
            )}
            {tipo === "escrever" && <textarea name="conteudo" aria-label="Conteúdo" rows={3} maxLength={40000} />}
            <button type="submit" className="ask" disabled={est.parado || (tipo === "executar" && !est.comandos.length)}>Propor</button>
          </form>
          {est.pendentes.map((p) => (
            <div key={p.id} className="linha-form" role="group" aria-label={`Pedido: ${p.resumo}`}>
              <span>{p.resumo}</span>
              {!p.aprovado ? <button type="button" className="ask" onClick={() => void rodar((c) => aprovarPc(c, p.id))}>Aprovar</button> : <button type="button" className="ask" onClick={() => void rodar(async (c) => { const r = await executarPc(c, p.id); setImagem(r.png_base64 ? `data:image/png;base64,${r.png_base64}` : ""); setSaida(r.saida ?? (r.png_base64 ? `Captura ${r.largura}x${r.altura} (só neste navegador).` : r.feito ? `Gravado.${r.copia ? ` Cópia: ${r.copia}` : ""}` : "")); })}>Executar</button>}
              <button type="button" className="ask" onClick={() => void rodar((c) => recusarPc(c, p.id))}>Recusar</button>
            </div>
          ))}
          {saida && <pre aria-label="Resultado">{saida}</pre>}
          {imagem && /* eslint-disable-next-line @next/next/no-img-element */ <img src={imagem} alt="Captura da tela" className="captura-pc" />}
          <h4>Auditoria (últimas)</h4>
          <ul className="ledger">{aud.map((a, i) => <li key={`${a.em}-${i}`}>{new Date(a.em * 1000).toLocaleTimeString("pt-BR")} · {a.tipo} · {a.decisao}</li>)}{!aud.length && <li>sem registros</li>}</ul>
        </>
      )}
      {msg && est ? <p role="status">{msg}</p> : null}
    </article>
  );
}
