"use client";

import { useMemo, useState } from "react";
import { reais } from "@/lib/fabrica/texto";
import { CHANCE, ETAPAS, NOME_ETAPA, calcularFunil, degraus, objecoes, paraRetomar, pilhaDeValor, resumoFunilTexto, resumoPipeline, retomada, roteiroDeConversa, type Etapa, type Lead } from "@/lib/fabrica/vendas";
import { Bloco, BotaoCopiar, BotaoIA, Campo, ids, numero } from "./ui";
import type { SecaoProps } from "./tipos";

const hojeIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function Vendas({ d, set, aviso, projeto }: SecaoProps<"vendas">) {
  const [novo, setNovo] = useState({ nome: "", contato: "", valor: 0, etapa: "novo" as Etapa, proximo: "", nota: "" });
  const [mensagem, setMensagem] = useState("");
  const [resposta, setResposta] = useState("");
  const produto = d.produto.trim() || projeto.curso.nome.trim() || projeto.ebook.titulo.trim() || projeto.marketing.produto.trim();
  const funil = useMemo(() => calcularFunil(d), [d.meta, d.preco, d.taxa, d.custoPorVenda, d.conversaoPagina, d.conversaoVenda, d.cpc]); // eslint-disable-line react-hooks/exhaustive-deps
  const niveis = useMemo(() => degraus(d.preco), [d.preco]);
  const pilha = useMemo(() => pilhaDeValor(d.valorItens, d.preco), [d.valorItens, d.preco]);
  const resumo = useMemo(() => resumoPipeline(d.leads), [d.leads]);
  const hoje = hojeIso();
  const retomar = useMemo(() => paraRetomar(d.leads, hoje), [d.leads, hoje]);
  const objs = useMemo(() => objecoes(produto), [produto]);
  const conversa = useMemo(() => roteiroDeConversa({ produto, publico: "", nome: d.contato }), [produto, d.contato]);
  const msgs = useMemo(() => retomada(produto, d.contato), [produto, d.contato]);

  const mudarLead = (id: string, p: Partial<Lead>) => set({ leads: d.leads.map((l) => (l.id === id ? { ...l, ...p } : l)) });
  const addLead = () => {
    if (!novo.nome.trim()) return aviso("Escreva o nome do contato.");
    if (d.leads.length >= 200) return aviso("Limite de 200 contatos no funil. Apague os antigos.");
    set({ leads: [{ id: ids(), nome: novo.nome.trim().slice(0, 80), contato: novo.contato.trim().slice(0, 120), etapa: novo.etapa, valor: novo.valor, proximo: novo.proximo, nota: novo.nota.trim().slice(0, 400) }, ...d.leads] });
    setNovo({ nome: "", contato: "", valor: 0, etapa: "novo", proximo: "", nota: "" });
  };

  return (
    <div className="fab-secao">
      <Bloco titulo="Quanto você precisa vender" ajuda="Ponha a meta e o preço; a conta vai de trás para a frente até o número de visitantes. Os percentuais abaixo são um ponto de partida: troque pelos seus números reais assim que tiver.">
        <div className="form">
          <Campo rotulo="Produto (para os textos)" valor={d.produto} aoMudar={(v) => set({ produto: v })} max={120} dica={produto || "Nome do produto"} largo />
          <Campo rotulo="Meta de receita (R$)" tipo="number" min={0} max={100000000} valor={d.meta} aoMudar={(v) => set({ meta: numero(v, 0, 100000000) })} />
          <Campo rotulo="Preço (R$)" tipo="number" min={0} max={1000000} passo={1} valor={d.preco} aoMudar={(v) => set({ preco: numero(v, 0, 1000000) })} />
          <Campo rotulo="Taxa da plataforma e do pagamento (%)" tipo="number" min={0} max={100} passo={0.1} valor={d.taxa} aoMudar={(v) => set({ taxa: numero(v, 0, 100) })} />
          <Campo rotulo="Custo por venda (R$)" tipo="number" min={0} max={1000000} passo={1} valor={d.custoPorVenda} aoMudar={(v) => set({ custoPorVenda: numero(v, 0, 1000000) })} />
          <Campo rotulo="Visitantes que viram contato (%)" tipo="number" min={0} max={100} passo={0.5} valor={d.conversaoPagina} aoMudar={(v) => set({ conversaoPagina: numero(v, 0, 100) })} />
          <Campo rotulo="Contatos que compram (%)" tipo="number" min={0} max={100} passo={0.5} valor={d.conversaoVenda} aoMudar={(v) => set({ conversaoVenda: numero(v, 0, 100) })} />
          <Campo rotulo="Custo por visita paga (R$, 0 se for orgânico)" tipo="number" min={0} max={1000} passo={0.1} valor={d.cpc} aoMudar={(v) => set({ cpc: numero(v, 0, 1000) })} />
        </div>
        {funil.ok ? (
          <div className="fab-metricas" role="status" aria-label="Resultado do funil">
            <dl>
              <div><dt>Vendas</dt><dd>{funil.vendas}</dd></div>
              <div><dt>Contatos</dt><dd>{funil.contatos}</dd></div>
              <div><dt>Visitantes</dt><dd>{funil.visitantes}</dd></div>
              <div><dt>Investimento</dt><dd>{reais(funil.investimento)}</dd></div>
              <div><dt>Lucro por venda</dt><dd>{reais(funil.lucroPorVenda)}</dd></div>
              <div><dt>Lucro no fim</dt><dd className={funil.lucro < 0 ? "neg" : ""}>{reais(funil.lucro)}</dd></div>
              <div><dt>Custo por cliente</dt><dd>{reais(funil.cac)}</dd></div>
              <div><dt>Retorno do investimento</dt><dd>{funil.roi === null ? "sem anúncio" : `${funil.roi.toLocaleString("pt-BR")}%`}</dd></div>
            </dl>
            {funil.lucro < 0 && funil.investimento > 0 && <p className="note erro">Com estes números você perde dinheiro. Aumente o preço, melhore a conversão ou baixe o custo da visita antes de anunciar.</p>}
            <BotaoCopiar texto={resumoFunilTexto(funil)} rotulo="Copiar resumo" onAviso={aviso} />
          </div>
        ) : (
          <p className="note erro" role="status">{funil.erro}</p>
        )}
      </Bloco>

      <Bloco titulo="Preço e oferta" ajuda="Três degraus ajudam cada pessoa a escolher o que cabe nela. A pilha de valor soma o que você cobraria por cada item separado: use só valores verdadeiros.">
        {niveis.length > 0 && (
          <div className="fab-grade">
            {niveis.map((n) => (
              <article key={n.nome} className="fab-cartao">
                <h4>{n.nome}</h4>
                <p><strong>{reais(n.preco)}</strong></p>
                <p className="note">{n.inclui}</p>
              </article>
            ))}
          </div>
        )}
        {d.valorItens.map((it, i) => (
          <div key={i} className="linha-form">
            <div className="grow"><Campo rotulo={`Item ${i + 1}`} valor={it.nome} aoMudar={(v) => set({ valorItens: d.valorItens.map((x, j) => (j === i ? { ...x, nome: v } : x)) })} max={100} /></div>
            <div className="estreito"><Campo rotulo="Valor (R$)" tipo="number" min={0} max={1000000} valor={it.valor} aoMudar={(v) => set({ valorItens: d.valorItens.map((x, j) => (j === i ? { ...x, valor: numero(v, 0, 1000000) } : x)) })} /></div>
            <button type="button" className="ask peq" onClick={() => set({ valorItens: d.valorItens.filter((_, j) => j !== i) })} aria-label={`Remover o item ${i + 1}`}>Remover</button>
          </div>
        ))}
        <div className="row">
          <button type="button" className="ask peq" disabled={d.valorItens.length >= 12} onClick={() => set({ valorItens: [...d.valorItens, { nome: "", valor: 0 }] })}>Adicionar item à pilha</button>
        </div>
        {pilha.itens.length > 0 && (
          <p className="note" role="status">
            Soma dos itens: {reais(pilha.total)}. Preço: {reais(d.preco)}.{" "}
            {pilha.economia > 0 ? `Quem compra tudo junto paga ${pilha.percentual}% a menos que comprando separado.` : "O preço está no valor da soma ou acima: reveja os itens ou o preço."}
          </p>
        )}
      </Bloco>

      <Bloco titulo="Conversa de venda" ajuda="Roteiro de seis passos para conversar pelo WhatsApp ou ao vivo. Ouça mais do que fale; se o produto não serve, diga.">
        <Campo rotulo="Nome de quem você vai atender (opcional)" valor={d.contato} aoMudar={(v) => set({ contato: v })} max={80} />
        <ol className="fab-passos">
          {conversa.map((c) => (
            <li key={c.etapa}>
              <strong>{c.etapa}</strong> <span className="note">{c.objetivo}</span>
              <p>{c.fala}</p>
              <BotaoCopiar texto={c.fala} onAviso={aviso} />
            </li>
          ))}
        </ol>
      </Bloco>

      <Bloco titulo="Objeções, com respostas honestas" ajuda="Quem hesita quer segurança, não pressão. Todas as respostas deixam a saída aberta.">
        {objs.map((o) => (
          <details key={o.objecao} className="fab-cap">
            <summary>“{o.objecao}”</summary>
            <p>{o.resposta}</p>
            <BotaoCopiar texto={o.resposta} onAviso={aviso} />
          </details>
        ))}
        <Campo rotulo="Cole a mensagem de um cliente para a IA responder" valor={mensagem} aoMudar={setMensagem} area={3} max={400} />
        <div className="row">
          <BotaoIA tarefa="resposta" rotulo="Responder com IA" desligado={!mensagem.trim()} dados={() => ({ produto: produto || "meu produto", mensagem })} aoTexto={setResposta} />
        </div>
        {resposta && (
          <>
            <pre className="fab-texto" tabIndex={0}>{resposta}</pre>
            <BotaoCopiar texto={resposta} onAviso={aviso} />
          </>
        )}
      </Bloco>

      <Bloco titulo="Retomar contato" ajuda="Quatro mensagens, no máximo. Se a pessoa disser que não, pare.">
        <ul className="fab-lista">
          {msgs.map((m) => (
            <li key={m.dias}>
              <span>
                {m.mensagem}
                <small>{m.quando}</small>
              </span>
              <BotaoCopiar texto={m.mensagem} onAviso={aviso} />
            </li>
          ))}
        </ul>
      </Bloco>

      <Bloco titulo="Funil de contatos" ajuda={`Previsão de receita: ${reais(resumo.previsao)} (cada etapa pesa: ${ETAPAS.filter((e) => e !== "fechado" && e !== "perdido").map((e) => `${NOME_ETAPA[e].toLowerCase()} ${Math.round(CHANCE[e] * 100)}%`).join(", ")}). Fechado: ${reais(resumo.ganho)}${resumo.taxaFechamento === null ? "" : ` · taxa de fechamento ${resumo.taxaFechamento}%`}.`}>
        <div className="form">
          <Campo rotulo="Nome" valor={novo.nome} aoMudar={(v) => setNovo({ ...novo, nome: v })} max={80} />
          <Campo rotulo="Contato (telefone, e-mail ou @)" valor={novo.contato} aoMudar={(v) => setNovo({ ...novo, contato: v })} max={120} />
          <Campo rotulo="Valor da venda (R$)" tipo="number" min={0} max={10000000} valor={novo.valor} aoMudar={(v) => setNovo({ ...novo, valor: numero(v, 0, 10000000) })} />
          <label className="field">
            <span>Etapa</span>
            <select value={novo.etapa} onChange={(e) => setNovo({ ...novo, etapa: e.target.value as Etapa })}>
              {ETAPAS.map((e) => <option key={e} value={e}>{NOME_ETAPA[e]}</option>)}
            </select>
          </label>
          <Campo rotulo="Retomar em" tipo="date" valor={novo.proximo} aoMudar={(v) => setNovo({ ...novo, proximo: v })} />
          <Campo rotulo="Anotação" valor={novo.nota} aoMudar={(v) => setNovo({ ...novo, nota: v })} max={400} />
        </div>
        <div className="row">
          <button type="button" className="ask" onClick={addLead}>Adicionar contato</button>
        </div>
        {retomar.length > 0 && (
          <p className="note" role="status">
            Para retomar hoje: {retomar.slice(0, 6).map((l) => l.nome).join(", ")}
            {retomar.length > 6 ? ` e mais ${retomar.length - 6}` : ""}.
          </p>
        )}
        {ETAPAS.map((e) => {
          const lista = d.leads.filter((l) => l.etapa === e);
          return (
            <div key={e} className="fab-coluna">
              <h4>
                {NOME_ETAPA[e]} <span className="note">{lista.length} · {reais(resumo.porEtapa[e].valor)}</span>
              </h4>
              {lista.map((l) => (
                <article key={l.id} className={`fab-lead${l.proximo && l.proximo <= hoje && e !== "fechado" && e !== "perdido" ? " atrasado" : ""}`}>
                  <p>
                    <strong>{l.nome}</strong> {l.contato && <span className="note">{l.contato}</span>} · {reais(l.valor)}
                  </p>
                  {l.nota && <p className="note">{l.nota}</p>}
                  <div className="row">
                    <label className="field">
                      <span>Etapa de {l.nome}</span>
                      <select value={l.etapa} onChange={(ev) => mudarLead(l.id, { etapa: ev.target.value as Etapa })}>
                        {ETAPAS.map((x) => <option key={x} value={x}>{NOME_ETAPA[x]}</option>)}
                      </select>
                    </label>
                    <label className="field">
                      <span>Retomar {l.nome} em</span>
                      <input type="date" value={l.proximo} onChange={(ev) => mudarLead(l.id, { proximo: ev.target.value })} />
                    </label>
                    <button type="button" className="ask peq" onClick={() => set({ leads: d.leads.filter((x) => x.id !== l.id) })} aria-label={`Remover ${l.nome}`}>Remover</button>
                  </div>
                </article>
              ))}
            </div>
          );
        })}
        {d.leads.length === 0 && <p className="note">Nenhum contato ainda. Adicione quem demonstrou interesse e marque quando retomar.</p>}
      </Bloco>
    </div>
  );
}
