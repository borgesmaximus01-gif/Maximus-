"use client";

import { useEffect, useState } from "react";
import { CATEGORIAS, buscar, esquecer, gravar, ler, podarExpirados, salvar, type Categoria, type ItemMemoria } from "@/lib/memoriaMax";

const NOME: Record<Categoria, string> = { episodica: "Episódica (o que aconteceu)", semantica: "Semântica (conhecimento)", pessoal: "Pessoal (sobre você)", operacional: "Operacional (como trabalhar)", agente: "De um agente" };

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
      aplicar(salvar(itens, { ...(editando ? { id: editando } : {}), categoria: cat, ...(cat === "agente" ? { agente: agente.trim().toLowerCase() } : {}), titulo: titulo.trim(), texto: texto.trim(), natureza: hipotese ? "hipotese" : "fato", origem: "dono", ...(d > 0 ? { expira: Date.now() + d * 86_400_000 } : {}) }));
      setTitulo(""); setTexto(""); setDias(""); setEditando(null); setMsg("Guardado.");
    } catch (err) {
      setMsg(err instanceof Error && /cheia/.test(err.message) ? err.message : "Confira o título, o texto e, para memória de agente, o nome do agente.");
    }
  };
  const lista = q.trim() ? buscar(itens, { consulta: q, max: 50 }) : buscar(itens, { max: 50 });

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
      <label className="field"><span>Buscar na memória</span><input value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} /></label>
      {lista.length === 0 ? <p className="note">Nada guardado ainda{q ? " para essa busca" : ""}.</p> : (
        <ul>
          {lista.map((i) => (
            <li key={i.id}>
              <b>{i.titulo}</b> <small>· {i.categoria}{i.agente ? ` (${i.agente})` : ""} · {i.natureza === "hipotese" ? "hipótese" : "fato"} · origem: {i.origem}{i.expira ? ` · expira em ${new Date(i.expira).toLocaleDateString("pt-BR")}` : ""}</small>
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
