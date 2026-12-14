"use client";

import { useEffect, useState } from "react";
import { comprimir, conflitos, recuperar, resolverConflito, salvarInteligente } from "@/lib/memoriaInteligente";
import { CATEGORIAS, buscar, esquecer, gravar, ler, podarExpirados, type Categoria, type ItemMemoria } from "@/lib/memoriaMax";

const NOME: Record<Categoria, string> = { episodica: "Episódica (o que aconteceu)", semantica: "Semântica (conhecimento)", procedural: "Procedural (como fazer)", pessoal: "Pessoal (sobre você)", operacional: "Operacional (como trabalhar)", agente: "De um agente" };

/** Memória estruturada do Max: o dono vê, corrige e apaga. Fica só neste aparelho. */
export default function MemoriaMaxPainel() {
  const [itens, setItens] = useState<ItemMemoria[]>([]);
  const [cat, setCat] = useState<Categoria>("semantica");
  const [titulo, setTitulo] = useState("");
  const [texto, setTexto] = useState("");
  const [agente, setAgente] = useState("");
  const [hipotese, setHipotese] = useState(false);
  const [dias, setDias] = useState("");
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState("");
  const [editando, setEditando] = useState<string | null>(null);

  useEffect(() => setItens(podarExpirados(ler())), []);
  const aplicar = (l: ItemMemoria[]) => { setItens(l); if (!gravar(l)) setMsg("Não consegui guardar neste navegador (armazenamento indisponível)."); };

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const d = Number(dias);
      const r = salvarInteligente(itens, { ...(editando ? { id: editando } : {}), categoria: cat, ...(cat === "agente" ? { agente: agente.trim().toLowerCase() } : {}), titulo: titulo.trim(), texto: texto.trim(), natureza: hipotese ? "hipotese" : "fato", origem: "dono", ...(d > 0 ? { expira: Date.now() + d * 86_400_000 } : {}) });
      aplicar(r.itens);
      setTitulo(""); setTexto(""); setDias(""); setEditando(null); setMsg({ criada: "Guardado.", repetida: "Você já tinha isso guardado; só renovei a data.", atualizada: "Atualizei a memória existente com o valor novo.", conflito: "Isto contradiz outra memória: guardei como hipótese. Escolha qual vale abaixo." }[r.resultado.acao]);
    } catch (err) {
      setMsg(err instanceof Error && /cheia/.test(err.message) ? err.message : "Confira o título, o texto e, para memória de agente, o nome do agente.");
    }
  };
  const lista = q.trim() ? recuperar(itens, q, { max: 50, incluirPessoal: true }).map((x) => x.item) : buscar(itens, { max: 50 });
  const emConflito = conflitos(itens);
  const compactar = () => { const r = comprimir(itens); aplicar(r.itens); setMsg(r.resumidos ? `Resumi ${r.resumidos} conversas antigas em ${r.resumos} item(ns) de memória.` : "Nada para compactar: só conversas automáticas com mais de 30 dias entram (mínimo de 5 por mês)."); };

  return (
    <section aria-label="Memória do Max">
      <h3 className="h3">Memória do Max</h3>
      <p className="note">Fatos e hipóteses que você quer que o Max lembre. Só neste aparelho. Itens pessoais nunca vão sozinhos para a IA; os demais entram quando a pergunta combina com eles.</p>
      <form className="linha-form" onSubmit={enviar}>
        <label className="field"><span>Categoria</span>
          <select value={cat} onChange={(e) => setCat(e.target.value as Categoria)}>{CATEGORIAS.map((c) => (<option key={c} value={c}>{NOME[c]}</option>))}</select>
        </label>
        {cat === "agente" && <label className="field estreito"><span>Agente</span><input value={agente} onChange={(e) => setAgente(e.target.value)} maxLength={20} placeholder="ex.: honor" /></label>}
        <label className="field"><span>Título</span><input value={titulo} onChange={(e) => setTitulo(e.target.value)} maxLength={80} required /></label>
        <label className="field grow"><span>Texto</span><input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={800} required /></label>
        <label className="field estreito"><span>Expira em (dias)</span><input value={dias} onChange={(e) => setDias(e.target.value.replace(/\D/g, "").slice(0, 4))} inputMode="numeric" placeholder="nunca" /></label>
        <label className="marca"><input type="checkbox" checked={hipotese} onChange={(e) => setHipotese(e.target.checked)} /> É hipótese, não fato confirmado</label>
        <button type="submit" className="ask">{editando ? "Salvar correção" : "Guardar"}</button>
      </form>
      {msg && <p className="note" role="status">{msg}</p>}
      {emConflito.length > 0 && (
        <div role="alert">
          <h4 className="h3">Memórias em conflito</h4>
          <ul>
            {emConflito.map((n) => { const v = itens.find((i) => i.id === n.conflitaCom)!; return (
              <li key={n.id}>
                <b>Guardado antes:</b> {v.texto} <button type="button" className="ghost" onClick={() => aplicar(resolverConflito(itens, v.id))}>Manter este</button><br />
                <b>Novo:</b> {n.texto} <button type="button" className="ghost" onClick={() => aplicar(resolverConflito(itens, n.id))}>Manter este</button>
              </li>); })}
          </ul>
        </div>
      )}
      <button type="button" className="ghost" onClick={compactar}>Compactar conversas antigas</button>
      <label className="field"><span>Buscar na memória</span><input value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} /></label>
      {lista.length === 0 ? <p className="note">Nada guardado ainda{q ? " para essa busca" : ""}.</p> : (
        <ul>
          {lista.map((i) => (
            <li key={i.id}>
              <b>{i.titulo}</b> <small>· {i.categoria}{i.agente ? ` (${i.agente})` : ""} · {i.natureza === "hipotese" ? "hipótese" : "fato"} · origem: {i.origem}{i.entidades?.length ? ` · ligado a: ${i.entidades.join(", ")}` : ""}{i.fontes ? ` · resumo de ${i.fontes.length} itens` : ""}{i.expira ? ` · expira em ${new Date(i.expira).toLocaleDateString("pt-BR")}` : ""}</small>
              <br />{i.texto}{" "}
              <button type="button" className="ghost" onClick={() => { setEditando(i.id); setCat(i.categoria); setAgente(i.agente ?? ""); setTitulo(i.titulo); setTexto(i.texto); setHipotese(i.natureza === "hipotese"); setMsg("Editando: altere e salve a correção."); }}>Corrigir</button>{" "}
              <button type="button" className="ghost" onClick={() => aplicar(esquecer(itens, i.id))}>Esquecer</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
