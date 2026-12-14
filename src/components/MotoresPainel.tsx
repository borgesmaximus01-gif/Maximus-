"use client";

import { useEffect, useState } from "react";
import { detectarHardware, modelosQueCabem, recomendado, type Hardware } from "@/lib/motores/hardware";
import { MOTORES, gravarMotor, lerMotor, medirMotor, ranquear, sondarTodos, type ConfigMotor, type Medida, type MotorId, type Sondagem } from "@/lib/motores/motores";

type Ordem = ConfigMotor["ordem"][number];
const NOME: Record<Ordem, string> = { ollama: "Ollama", llamacpp: "llama.cpp", vllm: "vLLM", sglang: "SGLang", webllm: "Modelo do navegador (WebGPU)" };

/** Aparelho, motores locais (Ollama, llama.cpp, vLLM, SGLang), ordem de fallback e medição de desempenho. Tudo aqui roda no navegador do dono. */
export default function MotoresPainel() {
  const [hw, setHw] = useState<Hardware | null>(null);
  const [sond, setSond] = useState<Sondagem[]>([]);
  const [cfg, setCfg] = useState<ConfigMotor | null>(null);
  const [medidas, setMedidas] = useState<Medida[]>([]);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { void detectarHardware().then(setHw); setCfg(lerMotor()); }, []);

  const sondar = async () => { setOcupado(true); setSond(await sondarTodos()); setOcupado(false); };
  const salvar = (c: ConfigMotor | null) => { setCfg(c); gravarMotor(c); };
  const ordem = cfg?.ordem ?? [];
  const alternar = (id: Ordem) => salvar(ordem.includes(id) ? (ordem.length === 1 ? null : { ...(cfg as ConfigMotor), ordem: ordem.filter((x) => x !== id) }) : { modelos: cfg?.modelos ?? {}, ordem: [...ordem, id] });
  const subir = (i: number) => { if (!cfg || i === 0) return; const o = [...cfg.ordem]; [o[i - 1], o[i]] = [o[i], o[i - 1]]; salvar({ ...cfg, ordem: o }); };
  async function medir() {
    setOcupado(true);
    const out: Medida[] = [];
    for (const s of sond.filter((x) => x.disponivel && x.modelos.length)) out.push(await medirMotor(s.id, cfg?.modelos[s.id] && s.modelos.includes(cfg.modelos[s.id]) ? cfg.modelos[s.id] : s.modelos[0]));
    setMedidas(ranquear(out));
    setOcupado(false);
  }
  const cabem = hw ? modelosQueCabem(hw) : [];
  const rec = recomendado(cabem);

  return (
    <section aria-label="Motores de IA locais" style={{ marginTop: 16 }}>
      <h3>Aparelho e motores locais</h3>
      {hw && (
        <p className="note" role="status">
          Núcleos: {hw.nucleos ?? "não informado"} · Memória: {hw.memoriaGB === null ? "não informada" : `${hw.memoriaGB} GB${hw.memoriaTetoChrome ? " ou mais (o navegador limita a 8)" : ""}`} · GPU: {hw.gpu.disponivel ? `${hw.gpu.nome ?? "WebGPU disponível"}${hw.gpu.maxBufferGB ? `, maior bloco ${hw.gpu.maxBufferGB} GB` : ""}` : "sem WebGPU neste navegador"}.
          O navegador não informa VRAM nem uso da GPU: a recomendação abaixo é uma estimativa.
        </p>
      )}
      {hw?.gpu.disponivel && <ul aria-label="Modelos do navegador que cabem">{cabem.map((m) => <li key={m.id}>{m.nome}: {m.cabe === "sim" ? "cabe" : m.cabe === "talvez" ? "talvez caiba" : "não cabe"} — {m.porque}{rec?.id === m.id ? " (recomendado)" : ""}</li>)}</ul>}
      <p>
        <button type="button" onClick={sondar} disabled={ocupado}>{ocupado ? "Procurando…" : "Procurar motores no meu computador"}</button>
      </p>
      <ul aria-label="Motores encontrados">
        {MOTORES.map((m) => {
          const s = sond.find((x) => x.id === m.id);
          return (
            <li key={m.id}>
              <strong>{m.nome}</strong> (porta {m.porta}): {!s ? "não verificado" : s.disponivel ? `rodando, ${s.modelos.length} modelo(s)${s.ms !== null ? `, respondeu em ${s.ms} ms` : ""}` : `indisponível — ${s.erro}`}
              {s?.disponivel && s.modelos.length > 0 && (
                <label> Modelo <select aria-label={`Modelo no ${m.nome}`} value={cfg?.modelos[m.id] ?? ""} onChange={(e) => salvar({ ordem: cfg?.ordem ?? [], modelos: { ...(cfg?.modelos ?? {}), [m.id]: e.target.value } })}><option value="">(o primeiro)</option>{s.modelos.map((x) => <option key={x}>{x}</option>)}</select></label>
              )}
              {s && !s.disponivel && <details><summary>Como ligar</summary><p>{m.ajuda}</p></details>}
            </li>
          );
        })}
      </ul>
      <h4>Ordem de uso e fallback</h4>
      <p className="note">Com a ordem escolhida, o Max usa o primeiro que estiver respondendo e passa para o próximo se ele cair, avisando. Só vale se você não tiver chave de IA configurada; com chave, vale o Conselho de IAs.</p>
      <ul aria-label="Ordem dos motores">
        {(Object.keys(NOME) as Ordem[]).map((id) => (
          <li key={id}>
            <label><input type="checkbox" checked={ordem.includes(id)} onChange={() => alternar(id)} /> {NOME[id]}</label>
            {ordem.includes(id) && <> <small>{ordem.indexOf(id) + 1}º</small> <button type="button" disabled={ordem.indexOf(id) === 0} aria-label={`Subir ${NOME[id]}`} onClick={() => subir(ordem.indexOf(id))}>Subir</button></>}
          </li>
        ))}
      </ul>
      <p><button type="button" onClick={medir} disabled={ocupado || !sond.some((s) => s.disponivel && s.modelos.length)}>Medir desempenho dos motores ligados</button></p>
      {medidas.length > 0 && (
        <table aria-label="Desempenho dos motores">
          <thead><tr><th>Motor</th><th>Modelo</th><th>1º pedaço</th><th>Total</th><th>Tokens/s (estimado)</th></tr></thead>
          <tbody>{medidas.map((m) => <tr key={m.motor}><td>{NOME[m.motor as MotorId]}</td><td>{m.modelo}</td><td>{m.ok ? `${m.msPrimeiro ?? "—"} ms` : m.erro}</td><td>{m.msTotal ?? "—"} ms</td><td>{m.tokPorSeg ?? "—"}</td></tr>)}</tbody>
        </table>
      )}
    </section>
  );
}
