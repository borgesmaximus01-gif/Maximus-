"use client";

import { useEffect, useState } from "react";
import { lerConselho, membrosComChave } from "@/lib/conselho";
import { PROVEDORES } from "@/lib/cerebroia";
import { INVENTARIO } from "@/lib/nucleo/modelos";
import { apagarMetricas, chaveMetrica, estimar, lerMetricas, type Metricas } from "@/lib/nucleo/metricas";
import { ECOSSISTEMA } from "@/lib/nucleo/agentes";
import { modelosLocaisConhecidos, type ModeloLocal } from "@/lib/motorLocal";

/**
 * Mostra o que o MAXIMUS SABE (medido) e o que só supõe (palpite do catálogo). Um modelo só aparece como "ok" depois
 * de ter respondido de verdade neste aparelho; "não testado" é o estado de quem só está cadastrado.
 */
const ROTULO = { nao_testado: "não testado", ok: "ok (medido)", instavel: "instável", indisponivel: "indisponível" } as const;

export default function Ecossistema() {
  const [m, setM] = useState<Metricas>({});
  const [locais, setLocais] = useState<ModeloLocal[]>([]);
  const [naConta, setNaConta] = useState<Set<string>>(new Set());
  useEffect(() => {
    const atualiza = () => {
      setM(lerMetricas());
      setLocais(modelosLocaisConhecidos());
      const c = lerConselho();
      setNaConta(new Set(c ? membrosComChave(c).map((x) => `${x.p}|${x.m}`) : []));
    };
    atualiza();
    const t = setInterval(atualiza, 4000);
    return () => clearInterval(t);
  }, []);
  const medidos = INVENTARIO.filter((p) => (m[chaveMetrica(PROVEDORES[p.prov].base, p.id)]?.n ?? 0) > 0).length;
  return (
    <article className="cartao-conexao">
      <header>
        <h3>Ecossistema: modelos e agentes</h3>
        <span className="selo">{medidos} de {INVENTARIO.length} modelos medidos</span>
      </header>
      <p>
        O roteador escolhe a combinação de modelos de cada tarefa. A qualidade e a velocidade do catálogo são <strong>palpites iniciais</strong>; elas são trocadas pelas medições reais (latência, erros, disponibilidade, acertos nos testes) conforme você conversa e usa “Testar os modelos”. São {ECOSSISTEMA.length} agentes: Max, 26 especialistas e 26 auxiliares, cada um com ferramentas, permissões e memória própria.
      </p>
      <div className="tabela-rolavel">
        <table>
          <thead>
            <tr><th>Modelo</th><th>Provedor</th><th>Estado</th><th>Chamadas</th><th>Latência</th><th>Qualidade</th></tr>
          </thead>
          <tbody>
            {INVENTARIO.map((p) => {
              const k = chaveMetrica(PROVEDORES[p.prov].base, p.id);
              const e = estimar(m[k], p.prior);
              return (
                <tr key={`${p.prov}|${p.id}`}>
                  <td>{p.rotulo} <small>{p.params}</small>{p.pago ? " · pago" : ""}{naConta.has(`${p.prov}|${p.id}`) ? " · no conselho" : ""}</td>
                  <td>{p.prov}</td>
                  <td>{ROTULO[e.estado]}</td>
                  <td>{e.amostras}</td>
                  <td>{e.medido ? `${(e.lat / 1000).toFixed(1)} s` : `~${(p.prior.lat / 1000).toFixed(0)} s (palpite)`}</td>
                  <td>{(m[k]?.qn ?? 0) > 0 ? `${Math.round(e.qual * 100)}% (${m[k].qn} teste${m[k].qn > 1 ? "s" : ""})` : "sem teste"}</td>
                </tr>
              );
            })}
            {locais.map((l) => {
              const k = chaveMetrica(`motor:${l.prov}`, l.modelo);
              const e = estimar(m[k], { disp: 0.7, lat: 20000, qual: 0.55 });
              return (
                <tr key={`local|${l.prov}|${l.modelo}`}>
                  <td>{l.modelo} <small>{l.params}{l.gb ? ` · ${l.gb} GB` : ""}</small> · local · grátis · no seu computador</td>
                  <td>{l.prov}</td>
                  <td>{ROTULO[e.estado]}</td>
                  <td>{e.amostras}</td>
                  <td>{e.medido ? `${(e.lat / 1000).toFixed(1)} s` : "sem medição"}</td>
                  <td>{(m[k]?.qn ?? 0) > 0 ? `${Math.round(e.qual * 100)}% (${m[k].qn} teste${m[k].qn > 1 ? "s" : ""})` : "sem teste"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="linha-form">
        <button type="button" className="ask" onClick={() => { apagarMetricas(); setM({}); }}>Zerar medições</button>
      </div>
    </article>
  );
}
