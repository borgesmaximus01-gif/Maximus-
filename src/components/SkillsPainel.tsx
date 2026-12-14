"use client";

import { useEffect, useRef, useState } from "react";
import { SKILLS } from "@/lib/agente/skills";
import { lerTraces, sugerirSkills } from "@/lib/aprendizado/traces";
import { aprovar, avaliarRisco, comparar, criarSkill, definirEstado, desempenho, gravarGlobaisOff, gravarSkills, higiene, lerGlobaisOff, lerSkills, propor, rascunhoDeCandidata, rejeitar, remover, reverter, type SkillUsuario } from "@/lib/skills/catalogo";
import { otimizar, type Caso, type Relatorio } from "@/lib/skills/otimizar";
import { cabecalhosIA } from "@/lib/conselho";
import { lerProjetosArmazenados } from "@/lib/extensoes/armazem";

type Parecer = { skill: { nome: string; descricao: string; licenca: string | null; url: string }; parecer: { instalavel: boolean; motivos: string[]; avisos: string[]; texto: string } };
const pct = (x: number) => `${Math.round(x * 100)}%`;

/** Skills do Max: catálogo em 3 níveis, recomendação a partir de traces, importação segura, otimização reflexiva (estilo GEPA), versões e reversão. */
export default function SkillsPainel() {
  const [lista, setLista] = useState<SkillUsuario[]>([]);
  const [off, setOff] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  const [nome, setNome] = useState("");
  const [gat, setGat] = useState("");
  const [instr, setInstr] = useState("");
  const [escopo, setEscopo] = useState<"pessoal" | "projeto">("pessoal");
  const [lido, setLido] = useState<Parecer | null>(null);
  const [repo, setRepo] = useState("anthropics/skills");
  const [achadas, setAchadas] = useState<string[]>([]);
  const [alvo, setAlvo] = useState("");
  const [casos, setCasos] = useState<Caso[]>([]);
  const [novoCaso, setNovoCaso] = useState({ entrada: "", contem: "" });
  const [rel, setRel] = useState<Relatorio | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => { setLista(lerSkills()); setOff(lerGlobaisOff()); }, []);

  const traces = typeof window === "undefined" ? [] : lerTraces();
  const proj = (() => { try { const pj = lerProjetosArmazenados(); return pj.itens.find((x) => x.id === pj.ativo)?.id; } catch { return undefined; } })();
  const salvar = (n: SkillUsuario[]) => { setLista(n); gravarSkills(n); };
  const tenta = (f: () => void) => { try { f(); setMsg(""); } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } };
  const perf = desempenho(traces);
  const candidatas = sugerirSkills(traces).filter((c) => !lista.some((s) => s.origem === "trace" && s.nome.startsWith("Rotina:") && c.ids.length && rascunhoDeCandidata(c, traces).nome === s.nome));
  const achados = higiene(lista);

  async function consultar(corpo: object) {
    const r = await fetch("/api/skills/fonte", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), credentials: "same-origin" });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    if (!r.ok) throw new Error(typeof j.error === "string" ? j.error : `Falhou (${r.status}).`);
    return j;
  }
  async function rodarOtimizacao() {
    const s = lista.find((x) => x.id === alvo);
    if (!s || casos.length < 3) return;
    setOcupado(true); setRel(null); setMsg("");
    ctrl.current = new AbortController();
    const embaralhado = casos; // últimos 1/3 (ao menos 1) ficam só para validação
    const nVal = Math.max(1, Math.floor(casos.length / 3));
    try {
      const r = await otimizar({
        instrucoes: s.instrucoes, treino: embaralhado.slice(0, casos.length - nVal), validacao: embaralhado.slice(casos.length - nVal), orcamento: 40, sinal: ctrl.current.signal,
        llm: async (mensagens) => {
          const res = await fetch("/api/turno", { method: "POST", headers: { "Content-Type": "application/json", ...cabecalhosIA() }, body: JSON.stringify({ mensagens }), credentials: "same-origin", signal: ctrl.current?.signal });
          const d = (await res.json().catch(() => ({}))) as { texto?: string; error?: string };
          if (!res.ok || !d.texto) throw new Error(d.error ?? `Falhou (${res.status}).`);
          return d.texto;
        },
      });
      setRel(r);
      if (r.melhorou) salvar(propor(lista, s.id, r.instrucoes, "otimização reflexiva (estilo GEPA)", { antes: r.antes.validacao, depois: r.depois.validacao, n: Math.max(1, Math.floor(casos.length / 3)) }));
    } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } finally { setOcupado(false); }
  }

  return (
    <section aria-label="Skills do Max">
      <h3 className="h3">Skills</h3>
      <p className="note">Uma skill é uma instrução de método que o agente recebe quando o pedido combina. Vale a mais específica: projeto, depois pessoal, depois global. Nada muda sem a sua aprovação, e toda versão pode ser revertida.</p>
      {msg && <p role="alert" className="aviso">{msg}</p>}

      <h4>Globais (vêm com o Max)</h4>
      <ul aria-label="Skills globais">{SKILLS.map((g) => (
        <li key={g.id}><label><input type="checkbox" checked={!off.includes(g.id)} onChange={(e) => { const n = e.target.checked ? off.filter((x) => x !== g.id) : [...off, g.id]; setOff(n); gravarGlobaisOff(n); }} /> {g.nome}</label>{perf[g.id] ? <small> — {perf[g.id].ok}/{perf[g.id].n} acertos</small> : null}</li>
      ))}</ul>

      <h4>Minhas skills e de projeto</h4>
      {lista.length === 0 ? <p className="note">Nenhuma ainda.</p> : (
        <ul aria-label="Skills pessoais e de projeto">{lista.map((s) => {
          const c = comparar(traces, s.id);
          return (
            <li key={s.id}>
              <strong>{s.nome}</strong> <small>({s.escopo}{s.origem !== "manual" ? `, ${s.origem}` : ""}, {s.estado}, v{s.versoes[s.versoes.length - 1]?.v ?? 1})</small>
              <div>
                <button type="button" onClick={() => salvar(definirEstado(lista, s.id, s.estado === "ativa" ? "desativada" : "ativa"))}>{s.estado === "ativa" ? "Desativar" : "Ativar"}</button>{" "}
                <button type="button" aria-label={`Escolher ${s.nome} para otimizar`} onClick={() => setAlvo(s.id)}>Escolher para otimizar</button>{" "}
                <button type="button" onClick={() => salvar(remover(lista, s.id))}>Remover</button>
              </div>
              <small>{perf[s.id] ? `${perf[s.id].ok}/${perf[s.id].n} acertos, ${Math.round(perf[s.id].ms / perf[s.id].n)} ms em média` : "sem uso medido ainda"}{c.com && c.sem ? ` — com a skill ${pct(c.com.taxa)} (n=${c.com.n}) contra ${pct(c.sem.taxa)} sem ela (n=${c.sem.n})` : ""}</small>
              {s.proposta && (
                <div role="group" aria-label={`Proposta para ${s.nome}`}>
                  <p className="note">Proposta pendente: {s.proposta.motivo}{s.proposta.bench ? ` — validação ${pct(s.proposta.bench.antes)} → ${pct(s.proposta.bench.depois)}` : ""}</p>
                  <pre style={{ whiteSpace: "pre-wrap" }}>{s.proposta.instrucoes}</pre>
                  <button type="button" onClick={() => salvar(aprovar(lista, s.id))}>Aprovar</button>{" "}
                  <button type="button" onClick={() => salvar(rejeitar(lista, s.id))}>Rejeitar</button>
                </div>
              )}
              {s.versoes.length > 1 && (
                <details><summary>Versões ({s.versoes.length})</summary>
                  <ul>{s.versoes.map((v) => <li key={v.v}>v{v.v} — {v.motivo}{v.bench ? ` (${pct(v.bench.antes)} → ${pct(v.bench.depois)})` : ""} <button type="button" disabled={v.instrucoes === s.instrucoes} onClick={() => tenta(() => salvar(reverter(lista, s.id, v.v)))}>Voltar para esta</button></li>)}</ul>
                </details>
              )}
            </li>
          );
        })}</ul>
      )}
      {achados.length > 0 && <ul aria-label="Skills duplicadas ou em conflito">{achados.map((a) => <li key={a.a + a.b}>{a.tipo === "duplicada" ? "Duplicadas" : "Disputam os mesmos pedidos"}: {a.a} e {a.b}</li>)}</ul>}

      <h4>Nova skill</h4>
      <label className="field">Nome<input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={60} aria-label="Nome da skill" /></label>
      <label className="field">Palavras-gatilho (separe por vírgula)<input value={gat} onChange={(e) => setGat(e.target.value)} aria-label="Gatilhos da skill" /></label>
      <label className="field">Instruções<textarea value={instr} onChange={(e) => setInstr(e.target.value)} rows={3} maxLength={2000} aria-label="Instruções da skill" /></label>
      <label className="field">Nível<select value={escopo} onChange={(e) => setEscopo(e.target.value as "pessoal" | "projeto")} aria-label="Nível da skill"><option value="pessoal">Pessoal</option><option value="projeto" disabled={!proj}>Do projeto ativo</option></select></label>
      <button type="button" onClick={() => tenta(() => { salvar(criarSkill(lista, { nome, escopo, ...(escopo === "projeto" ? { projetoId: proj } : {}), gatilhos: gat.split(","), instrucoes: instr, origem: "manual" })); setNome(""); setGat(""); setInstr(""); })}>Criar skill</button>
      {instr && avaliarRisco(instr).bloqueios.length > 0 && <p className="note">Atenção: {avaliarRisco(instr).bloqueios.join("; ")}.</p>}

      <h4>Sugeridas pelas suas tarefas recorrentes</h4>
      {candidatas.length === 0 ? <p className="note">Quando uma tarefa se repetir com sucesso (3 vezes ou mais), ela aparece aqui.</p> : (
        <ul aria-label="Skills sugeridas">{candidatas.map((c) => <li key={c.ids.join()}>«{c.pedidoTipico}» — {c.vezes} vezes{c.ferramentas.length ? `, com ${c.ferramentas.join(", ")}` : ""} <button type="button" onClick={() => tenta(() => salvar(criarSkill(lista, rascunhoDeCandidata(c, traces))))}>Criar rascunho</button></li>)}</ul>
      )}
      {lista.filter((s) => s.estado === "rascunho").map((s) => <p key={s.id} className="note">Rascunho «{s.nome}»: revise e ative. <button type="button" onClick={() => salvar(definirEstado(lista, s.id, "ativa"))}>Ativar {s.nome}</button></p>)}

      <h4>Buscar skills em repositórios públicos</h4>
      <label className="field">Repositório<select value={repo} onChange={(e) => setRepo(e.target.value)} aria-label="Repositório de skills"><option>anthropics/skills</option><option>obra/superpowers</option></select></label>
      <button type="button" onClick={async () => { try { setMsg(""); setAchadas(((await consultar({ acao: "listar", repo })).itens as string[]) ?? []); } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } }}>Listar skills</button>
      <ul aria-label="Skills encontradas">{achadas.map((c) => <li key={c}>{c} <button type="button" onClick={async () => { try { setMsg(""); setLido((await consultar({ acao: "ler", repo, caminho: c })) as unknown as Parecer); } catch (e) { setMsg(e instanceof Error ? e.message : "Falhou."); } }}>Revisar</button></li>)}</ul>
      {lido && (
        <div role="group" aria-label="Revisão da skill externa">
          <p><strong>{lido.skill.nome}</strong> — licença: {lido.skill.licenca ?? "não informada"} — <a href={lido.skill.url} target="_blank" rel="noreferrer noopener">origem</a></p>
          {lido.parecer.motivos.length > 0 && <p role="alert">Não pode ser instalada: {lido.parecer.motivos.join("; ")}.</p>}
          {lido.parecer.avisos.length > 0 && <p className="note">{lido.parecer.avisos.join("; ")}</p>}
          <pre style={{ whiteSpace: "pre-wrap", maxHeight: 200, overflow: "auto" }}>{lido.parecer.texto}</pre>
          <button type="button" disabled={!lido.parecer.instalavel} onClick={() => tenta(() => { salvar(criarSkill(lista, { nome: lido.skill.nome, escopo: "pessoal", gatilhos: lido.skill.descricao.toLowerCase().split(/\W+/).filter((w) => w.length > 4).slice(0, 6), instrucoes: lido.parecer.texto, origem: "importada", estado: "rascunho", fonte: { url: lido.skill.url, licenca: lido.skill.licenca ?? "?" } })); setLido(null); })}>Instalar como rascunho</button>
        </div>
      )}

      <h4>Otimizar uma skill (reflexão e frente de Pareto, no estilo GEPA)</h4>
      <p className="note">Escreva casos de teste com um critério objetivo. O Max reescreve a instrução olhando o que falhou, escolhe a melhor num grupo de validação que ele não viu e mostra antes e depois. O resultado vira proposta: só vale se você aprovar. Usa a sua IA (no máximo ~40 chamadas).</p>
      <label className="field">Skill<select value={alvo} onChange={(e) => setAlvo(e.target.value)} aria-label="Skill a otimizar"><option value="">Escolha…</option>{lista.map((s) => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></label>
      <label className="field">Pedido do caso<input value={novoCaso.entrada} onChange={(e) => setNovoCaso({ ...novoCaso, entrada: e.target.value })} aria-label="Pedido do caso de teste" /></label>
      <label className="field">A resposta deve conter<input value={novoCaso.contem} onChange={(e) => setNovoCaso({ ...novoCaso, contem: e.target.value })} aria-label="Texto que a resposta deve conter" /></label>
      <button type="button" disabled={!novoCaso.entrada.trim() || !novoCaso.contem.trim()} onClick={() => { setCasos([...casos, { id: `c${casos.length + 1}`, entrada: novoCaso.entrada.trim(), criterios: [{ tipo: "contem", valor: novoCaso.contem.trim() }] }]); setNovoCaso({ entrada: "", contem: "" }); }}>Adicionar caso</button>
      <p className="note">{casos.length} caso(s); precisa de 3 ou mais (o último terço fica para validação).</p>
      <button type="button" className="primary" disabled={ocupado || !alvo || casos.length < 3} onClick={rodarOtimizacao}>{ocupado ? "Otimizando…" : "Otimizar"}</button>{" "}
      {ocupado && <button type="button" onClick={() => ctrl.current?.abort()}>Cancelar</button>}
      {rel && <p role="status">{rel.melhorou ? `Melhorou: validação ${pct(rel.antes.validacao)} → ${pct(rel.depois.validacao)} (treino ${pct(rel.antes.treino)} → ${pct(rel.depois.treino)}); proposta criada, aguardando a sua aprovação.` : `Sem melhora: ${rel.motivo}.`} {rel.chamadas} chamadas ao modelo.</p>}
    </section>
  );
}
