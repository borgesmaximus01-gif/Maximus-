"use client";

import { useCallback, useEffect, useState } from "react";
import { EVENTO, lerPlugins, lerProjetosArmazenados, lerServidores, salvarPlugins, salvarProjetosArmazenados, salvarServidores } from "@/lib/extensoes/armazem";
import { Gancho, Ganchos, lerGanchos, salvarGanchos } from "@/lib/extensoes/ganchos";
import { Servidor, urlPermitida } from "@/lib/extensoes/mcp";
import { alternar, avaliarPlugin, instalar, type Avaliacao } from "@/lib/extensoes/plugins";
import { ativar, criar, esquecer, lembrar, remover, type Projetos } from "@/lib/extensoes/projetos";

/** Painel das extensões do dono: projetos isolados, ganchos, servidores MCP e porta de entrada de plugins. Tudo fica no navegador dele. */
export default function Extensoes() {
  const [projetos, setProjetos] = useState<Projetos>({ ativo: null, itens: [] });
  const [ganchos, setGanchos] = useState<Gancho[] | null>([]);
  const [servidores, setServidores] = useState<Servidor[]>([]);
  const [plugins, setPlugins] = useState(lerPlugins());
  const [msg, setMsg] = useState("");

  const recarregar = useCallback(() => {
    setProjetos(lerProjetosArmazenados());
    setGanchos(lerGanchos());
    setServidores(lerServidores());
    setPlugins(lerPlugins());
  }, []);
  useEffect(() => {
    recarregar();
    window.addEventListener(EVENTO, recarregar);
    return () => window.removeEventListener(EVENTO, recarregar);
  }, [recarregar]);

  return (
    <details className="ext">
      <summary>Extensões: projetos, ganchos, MCP e plugins</summary>
      <p className="note">Tudo aqui é configurado só por você e fica neste navegador. {msg && <b role="status">{msg}</b>}</p>
      <Projetos_ projetos={projetos} onMudar={(p) => (salvarProjetosArmazenados(p) ? setProjetos(p) : setMsg("Não consegui salvar os projetos."))} />
      <Ganchos_ ganchos={ganchos} onMudar={(g) => (salvarGanchos(g) ? (setGanchos(g), setMsg("")) : setMsg("Gancho inválido."))} />
      <Mcp servidores={servidores} onMudar={(s) => (salvarServidores(s) ? (setServidores(s), setMsg("")) : setMsg("Servidor inválido."))} />
      <Plugins_ plugins={plugins} onMudar={(r) => (salvarPlugins(r), setPlugins(r))} />
    </details>
  );
}

function Projetos_({ projetos, onMudar }: { projetos: Projetos; onMudar: (p: Projetos) => void }) {
  const [nome, setNome] = useState("");
  const [nota, setNota] = useState("");
  const ativo = projetos.itens.find((p) => p.id === projetos.ativo);
  return (
    <section aria-label="Projetos">
      <h4>Projetos isolados</h4>
      <div className="row">
        <label htmlFor="ext-proj">Projeto ativo</label>
        <select id="ext-proj" value={projetos.ativo ?? ""} onChange={(e) => onMudar(ativar(projetos, e.target.value || null))}>
          <option value="">Nenhum</option>
          {projetos.itens.map((p) => <option key={p.id} value={p.id}>{p.nome}</option>)}
        </select>
        <input aria-label="Nome do novo projeto" value={nome} maxLength={60} onChange={(e) => setNome(e.target.value)} placeholder="Novo projeto" />
        <button className="ghost" disabled={!nome.trim()} onClick={() => (onMudar(criar(projetos, nome)), setNome(""))}>Criar</button>
        {ativo && <button className="ghost" onClick={() => onMudar(remover(projetos, ativo.id))}>Apagar projeto</button>}
      </div>
      {ativo && (
        <>
          <div className="row">
            <input aria-label="Nova nota do projeto" value={nota} maxLength={1500} onChange={(e) => setNota(e.target.value)} placeholder="Nota (vai ao Max só enquanto este projeto estiver ativo)" />
            <button className="ghost" disabled={!nota.trim()} onClick={() => (onMudar(lembrar(projetos, ativo.id, nota, "dono")), setNota(""))}>Anotar</button>
          </div>
          <ul className="ledger">
            {ativo.memoria.map((m) => (
              <li key={m.id}>
                <small>{m.origem}</small> {m.texto} <button className="rm" aria-label="Esquecer nota" onClick={() => onMudar(esquecer(projetos, ativo.id, m.id))}>×</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Ganchos_({ ganchos, onMudar }: { ganchos: Gancho[] | null; onMudar: (g: Gancho[]) => void }) {
  const [f, setF] = useState({ quando: "antes", ferramenta: "*", acao: "bloquear", motivo: "", campo: "", contem: "" });
  if (ganchos === null) return <section aria-label="Ganchos"><h4>Ganchos</h4><p className="note">As regras salvas estão corrompidas e foram ignoradas por segurança. Salve uma nova regra para recomeçar.</p><button className="ghost" onClick={() => onMudar([])}>Limpar regras</button></section>;
  const nova = (): Gancho | null => {
    const g = { id: `g${Date.now().toString(36)}`, quando: f.quando, ferramenta: f.ferramenta, acao: f.acao, motivo: f.motivo.trim(), ...(f.campo && f.contem ? { condicao: { campo: f.campo, contem: f.contem } } : {}) };
    const p = Gancho.safeParse(g);
    return p.success ? p.data : null;
  };
  const g = nova();
  return (
    <section aria-label="Ganchos">
      <h4>Ganchos (regras antes e depois de cada ferramenta do agente)</h4>
      <p className="note">Valem na aba Agente. “Confirmar” impede a execução automática: o agente avisa e você refaz o pedido.</p>
      <ul className="ledger">
        {ganchos.map((x) => (
          <li key={x.id}>
            <b>{x.acao}</b> {x.quando} de <code>{x.ferramenta}</code>{x.condicao ? ` se ${x.condicao.campo} contém “${x.condicao.contem}”` : ""}: {x.motivo}
            <button className="rm" aria-label={`Remover regra ${x.id}`} onClick={() => onMudar(ganchos.filter((y) => y.id !== x.id))}>×</button>
          </li>
        ))}
      </ul>
      <div className="row">
        <select aria-label="Quando" value={f.quando} onChange={(e) => setF({ ...f, quando: e.target.value })}><option value="antes">antes</option><option value="depois">depois</option></select>
        <input aria-label="Ferramenta (nome, prefixo* ou *)" value={f.ferramenta} onChange={(e) => setF({ ...f, ferramenta: e.target.value })} size={14} />
        <select aria-label="Ação" value={f.acao} onChange={(e) => setF({ ...f, acao: e.target.value })}><option value="bloquear">bloquear</option><option value="confirmar">confirmar</option><option value="registrar">registrar</option></select>
        <input aria-label="Motivo" value={f.motivo} maxLength={200} onChange={(e) => setF({ ...f, motivo: e.target.value })} placeholder="Motivo" />
        <input aria-label="Argumento (opcional)" value={f.campo} onChange={(e) => setF({ ...f, campo: e.target.value })} placeholder="argumento" size={10} />
        <input aria-label="Contém (opcional)" value={f.contem} onChange={(e) => setF({ ...f, contem: e.target.value })} placeholder="contém" size={10} />
        <button className="ghost" disabled={!g || ganchos.length >= 50} onClick={() => g && (onMudar(Ganchos.parse([...ganchos, g])), setF({ ...f, motivo: "" }))}>Adicionar regra</button>
      </div>
    </section>
  );
}

function Mcp({ servidores, onMudar }: { servidores: Servidor[]; onMudar: (s: Servidor[]) => void }) {
  const [f, setF] = useState({ id: "", nome: "", url: "", ferramentas: "" });
  const [lista, setLista] = useState<Record<string, { nome: string; descricao: string; somenteLeitura: boolean }[] | string>>({});
  const [args, setArgs] = useState<Record<string, string>>({});
  const [saida, setSaida] = useState("");
  const novo = (): Servidor | null => {
    const s = { id: f.id.trim(), nome: f.nome.trim(), url: f.url.trim(), ferramentas: f.ferramentas.split(",").map((x) => x.trim()).filter(Boolean) };
    return urlPermitida(s.url) && s.ferramentas.length ? (Servidor.safeParse(s).success ? s : null) : null;
  };
  const s = novo();
  async function chamar(srv: Servidor, ferramenta: string, confirmado = false) {
    let a: unknown = {};
    try {
      a = JSON.parse(args[`${srv.id}/${ferramenta}`] || "{}");
    } catch {
      return setSaida("Os argumentos precisam ser um JSON válido.");
    }
    const r = await fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "chamar", servidor: srv, ferramenta, args: a, ...(confirmado ? { confirmado: true } : {}) }) });
    const j = (await r.json().catch(() => ({}))) as { texto?: string; error?: string };
    if (r.status === 409 && window.confirm(`${j.error ?? "Esta ferramenta pode mudar algo."}\n\nChamar “${ferramenta}” em ${srv.nome}?`)) return chamar(srv, ferramenta, true);
    setSaida(r.ok ? (j.texto ?? "") : (j.error ?? "Falhou."));
  }
  async function listar(srv: Servidor) {
    const r = await fetch("/api/mcp", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ op: "listar", servidor: srv }) });
    const j = (await r.json().catch(() => ({}))) as { ferramentas?: { nome: string; descricao: string; somenteLeitura: boolean }[]; error?: string };
    setLista((l) => ({ ...l, [srv.id]: r.ok ? (j.ferramentas ?? []) : (j.error ?? "Falhou.") }));
  }
  return (
    <section aria-label="Servidores MCP">
      <h4>Servidores MCP</h4>
      <p className="note">Só HTTPS público. O agente só usa as ferramentas que você listar aqui, e só as que o servidor declara como somente leitura; as outras exigem seu clique.</p>
      {servidores.map((srv) => (
        <div key={srv.id} className="obj-row">
          <strong>{srv.nome}</strong> <small>{srv.url}</small> <small>({srv.ferramentas.join(", ")})</small>
          <button className="ghost" onClick={() => void listar(srv)}>Listar ferramentas</button>
          <button className="rm" aria-label={`Remover ${srv.nome}`} onClick={() => onMudar(servidores.filter((x) => x.id !== srv.id))}>×</button>
          {typeof lista[srv.id] === "string" && <p className="note" role="status">{lista[srv.id] as string}</p>}
          {Array.isArray(lista[srv.id]) && (lista[srv.id] as { nome: string; descricao: string; somenteLeitura: boolean }[]).map((t) => (
            <div key={t.nome} className="row">
              <span><b>{t.nome}</b> {t.somenteLeitura ? "(somente leitura)" : "(pede confirmação)"}</span>
              <input aria-label={`Argumentos de ${t.nome} (JSON)`} value={args[`${srv.id}/${t.nome}`] ?? ""} onChange={(e) => setArgs({ ...args, [`${srv.id}/${t.nome}`]: e.target.value })} placeholder='{"q":"…"}' />
              <button className="ghost" onClick={() => void chamar(srv, t.nome)}>Chamar</button>
            </div>
          ))}
        </div>
      ))}
      {saida && <pre className="note" aria-live="polite" style={{ whiteSpace: "pre-wrap" }}>{saida.slice(0, 3000)}</pre>}
      <div className="row">
        <input aria-label="Identificador do servidor" value={f.id} onChange={(e) => setF({ ...f, id: e.target.value })} placeholder="id (a-z, 0-9)" size={10} />
        <input aria-label="Nome do servidor" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} placeholder="Nome" size={12} />
        <input aria-label="Endereço do servidor (https)" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} placeholder="https://…" />
        <input aria-label="Ferramentas autorizadas (separadas por vírgula)" value={f.ferramentas} onChange={(e) => setF({ ...f, ferramentas: e.target.value })} placeholder="ferramentas autorizadas, separadas por vírgula" />
        <button className="ghost" disabled={!s || servidores.length >= 5 || servidores.some((x) => x.id === f.id.trim())} onClick={() => s && (onMudar([...servidores, s]), setF({ id: "", nome: "", url: "", ferramentas: "" }))}>Adicionar servidor</button>
      </div>
    </section>
  );
}

function Plugins_({ plugins, onMudar }: { plugins: { nome: string; versao: string; ativo: boolean }[]; onMudar: (r: { nome: string; versao: string; ativo: boolean }[]) => void }) {
  const [txt, setTxt] = useState("");
  const [av, setAv] = useState<Avaliacao | null>(null);
  const bruto = (): unknown => {
    try {
      return JSON.parse(txt);
    } catch {
      return null;
    }
  };
  return (
    <section aria-label="Plugins">
      <h4>Plugins</h4>
      <p className="note">Esta é só a porta de entrada: confere licença, origem, hash e permissões. <b>Nenhum código de plugin é carregado ou executado</b>; ativar apenas marca sua decisão.</p>
      <ul className="ledger">
        {plugins.map((p) => (
          <li key={p.nome}>
            <label><input type="checkbox" checked={p.ativo} onChange={(e) => onMudar(alternar(plugins, p.nome, e.target.checked))} /> {p.nome} {p.versao}</label>
            <button className="rm" aria-label={`Remover ${p.nome}`} onClick={() => onMudar(plugins.filter((x) => x.nome !== p.nome))}>×</button>
          </li>
        ))}
      </ul>
      <textarea aria-label="Manifesto do plugin (JSON)" value={txt} onChange={(e) => (setTxt(e.target.value), setAv(null))} rows={4} maxLength={4000} placeholder="Cole o manifesto JSON do plugin" />
      <div className="row">
        <button className="ghost" disabled={!txt.trim()} onClick={() => setAv(avaliarPlugin(bruto(), plugins))}>Avaliar</button>
        <button className="ghost" disabled={!av?.aceito} onClick={() => { const r = instalar(plugins, bruto()); setAv(r.avaliacao); onMudar(r.registro); setTxt(""); }}>Registrar (desligado)</button>
      </div>
      {av && <p className="note" role="status">{av.aceito ? `Aceito, risco ${av.risco}${av.exigeAutorizacaoExplicita ? "; pede permissões sensíveis" : ""}.` : `Recusado: ${av.motivos.join("; ")}.`}</p>}
    </section>
  );
}
