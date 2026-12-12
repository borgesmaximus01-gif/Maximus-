"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as calc from "@/lib/calc";
import { RODA_AREAS } from "@/lib/store";
import type { ModeId, Profile } from "@/lib/security";
import { ATLAS, ATLAS_MAP } from "@/lib/atlas";
import { Donut, LineChart, Radar } from "./charts";
import { estilo } from "@/lib/estilo";

type Ask = (mode: ModeId, text: string) => void;
type Props = {
  profile: Profile;
  roda: Record<string, number>;
  onRoda: (area: string, v: number) => void;
  onAsk: Ask;
  /** modelo do Atlas mostrado no palco 3D, e a peça sob o ponteiro */
  atlas: string | null;
  onAtlas: (id: string | null) => void;
  hover: string | null;
};

const INSTRUMENTS = [
  ["energia", "Energia"],
  ["forca", "Força"],
  ["sono", "Sono"],
  ["dinheiro", "Dinheiro"],
  ["revisao", "Revisão"],
  ["respiracao", "Respiração"],
  ["roda", "Roda da Vida"],
  ["atlas", "Atlas 3D"],
] as const;
type Inst = (typeof INSTRUMENTS)[number][0];

const num = (s: string) => {
  if (s.trim() === "") return null;
  const n = Number(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

function Num({ label, unit, value, onChange, min, max, step }: { label: string; unit?: string; value: string; onChange: (v: string) => void; min?: number; max?: number; step?: number }) {
  return (
    <label className="field">
      <span>{label}</span>
      <div>
        <input type="number" inputMode="decimal" value={value} min={min} max={max} step={step ?? "any"} onChange={(e) => onChange(e.target.value)} />
        {unit && <em>{unit}</em>}
      </div>
    </label>
  );
}

export default function Lab(props: Props) {
  const [inst, setInst] = useState<Inst>("energia");
  const { onAtlas } = props;
  // o modelo do Atlas só ocupa o palco enquanto o instrumento está aberto
  useEffect(() => {
    if (inst === "atlas") onAtlas(ATLAS[0].id);
    else onAtlas(null);
    return () => onAtlas(null);
  }, [inst, onAtlas]);
  return (
    <div className="panel lab" role="tabpanel">
      <p className="lead">Instrumentos para medir e simular. Tudo é calculado no seu navegador e nada é enviado.</p>
      <div className="chips" role="group" aria-label="Instrumentos">
        {INSTRUMENTS.map(([id, nome]) => (
          <button key={id} aria-pressed={inst === id} className={inst === id ? "on" : ""} onClick={() => setInst(id)}>
            {nome}
          </button>
        ))}
      </div>
      {inst === "energia" && <Energia profile={props.profile} onAsk={props.onAsk} />}
      {inst === "forca" && <Forca />}
      {inst === "sono" && <Sono />}
      {inst === "dinheiro" && <Dinheiro onAsk={props.onAsk} />}
      {inst === "revisao" && <Revisao />}
      {inst === "respiracao" && <Respiracao />}
      {inst === "roda" && <Roda roda={props.roda} onRoda={props.onRoda} onAsk={props.onAsk} />}
      {inst === "atlas" && <Atlas atlas={props.atlas} onAtlas={props.onAtlas} hover={props.hover} onAsk={props.onAsk} />}
    </div>
  );
}

/* -------------------------------------------------------------------- atlas */
const AREAS_ATLAS = ["Química", "Biologia", "Física", "Matemática"] as const;
function Atlas({ atlas, onAtlas, hover, onAsk }: { atlas: string | null; onAtlas: (id: string) => void; hover: string | null; onAsk: Ask }) {
  const m = atlas ? ATLAS_MAP[atlas] : ATLAS[0];
  return (
    <div className="inst">
      <p className="lead">Modelos científicos no palco 3D, com medidas reais. Arraste para girar e passe o mouse (ou toque) nas peças para identificá-las.</p>
      {AREAS_ATLAS.map((area) => (
        <div key={area} className="chips" role="group" aria-label={area}>
          <span className="grp">{area}</span>
          {ATLAS.filter((x) => x.area === area).map((x) => (
            <button key={x.id} aria-pressed={m.id === x.id} className={m.id === x.id ? "on" : ""} onClick={() => onAtlas(x.id)}>
              {x.titulo}
            </button>
          ))}
        </div>
      ))}
      <h3>{m.titulo}</h3>
      <p className="peca" role="status" aria-live="polite">
        {hover ? <b>{hover}</b> : "Aponte para uma peça do modelo."}
      </p>
      <ul className="checks">
        {m.fatos.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
      <button className="ask" onClick={() => onAsk("estudos", m.pergunta)}>
        Perguntar sobre isto
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ energia */
function Energia({ profile, onAsk }: { profile: Profile; onAsk: Ask }) {
  const [peso, setPeso] = useState(String(profile.pesoKg ?? ""));
  const [altura, setAltura] = useState(String(profile.alturaCm ?? ""));
  const [idade, setIdade] = useState(String(profile.idade ?? ""));
  const [sexo, setSexo] = useState<"m" | "f">(profile.sexo ?? "m");
  const [ativ, setAtiv] = useState<keyof typeof calc.FATOR_ATIVIDADE>(profile.atividade ?? "leve");
  const [obj, setObj] = useState<calc.Objetivo>("manter");

  const p = num(peso), a = num(altura), i = num(idade);
  const ok = p && a && i && p >= 25 && p <= 400 && a >= 100 && a <= 250 && i >= 10 && i <= 110;
  const r = useMemo(() => {
    if (!ok) return null;
    const tmb = calc.tmb({ pesoKg: p!, alturaCm: a!, idade: i!, sexo });
    const gasto = calc.gastoTotal(tmb, ativ);
    return { tmb, gasto, alvo: calc.macros(p!, gasto, obj), agua: calc.aguaLitros(p!), imc: calc.imc(p!, a!) };
  }, [ok, p, a, i, sexo, ativ, obj]);

  return (
    <section className="inst" aria-label="Energia e macros">
      <h3>Energia e macros</h3>
      <div className="form">
        <Num label="Peso" unit="kg" value={peso} onChange={setPeso} min={25} max={400} />
        <Num label="Altura" unit="cm" value={altura} onChange={setAltura} min={100} max={250} />
        <Num label="Idade" unit="anos" value={idade} onChange={setIdade} min={10} max={110} />
        <label className="field">
          <span>Sexo biológico</span>
          <select value={sexo} onChange={(e) => setSexo(e.target.value as "m" | "f")}>
            <option value="m">Masculino</option>
            <option value="f">Feminino</option>
          </select>
        </label>
        <label className="field">
          <span>Atividade</span>
          <select value={ativ} onChange={(e) => setAtiv(e.target.value as typeof ativ)}>
            <option value="sedentario">Sedentário</option>
            <option value="leve">Leve</option>
            <option value="moderado">Moderado</option>
            <option value="intenso">Intenso</option>
          </select>
        </label>
        <label className="field">
          <span>Objetivo</span>
          <select value={obj} onChange={(e) => setObj(e.target.value as calc.Objetivo)}>
            <option value="perder">Perder gordura</option>
            <option value="manter">Manter</option>
            <option value="ganhar">Ganhar massa</option>
          </select>
        </label>
      </div>
      {!r ? (
        <p className="empty">Preencha peso, altura e idade para calcular.</p>
      ) : (
        <>
          <Donut
            label={`Distribuição de calorias: proteína ${r.alvo.proteina} g, carboidrato ${r.alvo.carbo} g, gordura ${r.alvo.gordura} g`}
            center={`${r.alvo.kcal}`}
            sub="kcal por dia"
            parts={[
              { label: `Proteína ${r.alvo.proteina} g`, value: r.alvo.proteina * 4, tone: 1 },
              { label: `Carboidrato ${r.alvo.carbo} g`, value: r.alvo.carbo * 4, tone: 2 },
              { label: `Gordura ${r.alvo.gordura} g`, value: r.alvo.gordura * 9, tone: 3 },
            ]}
          />
          <dl className="readouts">
            <div><dt>Metabolismo basal</dt><dd>{r.tmb} kcal</dd></div>
            <div><dt>Gasto diário</dt><dd>{r.gasto} kcal</dd></div>
            <div><dt>IMC</dt><dd>{r.imc.valor} · {r.imc.faixa}</dd></div>
            <div><dt>Água</dt><dd>{r.agua} L</dd></div>
          </dl>
          <p className="note">Estimativa (Mifflin-St Jeor). Acompanhe o peso por 2 a 3 semanas e ajuste. Não substitui nutricionista.</p>
          <button className="ask" onClick={() => onAsk("nutricao", `Meu gasto estimado é ${r.gasto} kcal e a meta é ${r.alvo.kcal} kcal com ${r.alvo.proteina} g de proteína. Monte um dia de refeições realista para isso.`)}>
            Pedir cardápio ao MAXIMUS
          </button>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ força */
function Forca() {
  const [carga, setCarga] = useState("80");
  const [reps, setReps] = useState("8");
  const c = num(carga), n = num(reps);
  const rm = c && n && c > 0 && n >= 1 && n <= 20 ? calc.umRm(c, Math.round(n)) : null;
  const tabela = rm ? calc.tabelaRM(rm) : [];
  return (
    <section className="inst" aria-label="Estimativa de 1RM">
      <h3>1RM e cargas</h3>
      <div className="form">
        <Num label="Carga usada" unit="kg" value={carga} onChange={setCarga} min={1} />
        <Num label="Repetições feitas" unit="reps" value={reps} onChange={setReps} min={1} max={20} step={1} />
      </div>
      {!rm ? (
        <p className="empty">Informe a carga e de 1 a 20 repetições.</p>
      ) : (
        <>
          <p className="big-read">
            1RM estimado <b>{rm} kg</b>
          </p>
          <table className="rm-table">
            <caption className="sr">Percentual do 1RM, carga e repetições aproximadas</caption>
            <thead>
              <tr><th scope="col">%</th><th scope="col">Carga</th><th scope="col">Reps</th><th scope="col"><span className="sr">Barra</span></th></tr>
            </thead>
            <tbody>
              {tabela.map((t) => (
                <tr key={t.pct}>
                  <th scope="row">{t.pct}%</th>
                  <td>{t.carga} kg</td>
                  <td>~{t.reps}</td>
                  <td><progress className="mini" max={100} value={t.pct} aria-hidden="true" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">Fórmula de Epley: precisa mais com séries de até 10 repetições. Para testar carga máxima, use apoio e técnica segura.</p>
        </>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ sono */
function Sono() {
  const [modo, setModo] = useState<"acordar" | "dormir">("acordar");
  const [hora, setHora] = useState("06:30");
  const ops = modo === "acordar" ? calc.sonoParaAcordar(hora) : calc.sonoParaDormir(hora);
  const fmt = (h: number) => `${Math.floor(h)}h${h % 1 ? "30" : ""}`;
  return (
    <section className="inst" aria-label="Calculadora de ciclos de sono">
      <h3>Ciclos de sono</h3>
      <div className="seg-btns" role="group" aria-label="Modo">
        <button aria-pressed={modo === "acordar"} className={modo === "acordar" ? "on" : ""} onClick={() => setModo("acordar")}>Preciso acordar às</button>
        <button aria-pressed={modo === "dormir"} className={modo === "dormir" ? "on" : ""} onClick={() => setModo("dormir")}>Vou dormir às</button>
      </div>
      <label className="field">
        <span>{modo === "acordar" ? "Horário de acordar" : "Horário de deitar"}</span>
        <input type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
      </label>
      {ops ? (
        <ul className="sleep-opts">
          {ops.map((o) => (
            <li key={o.ciclos} className={o.horas >= 7 ? "good" : ""}>
              <b>{o.hora}</b>
              <span>{modo === "acordar" ? "deitar" : "acordar"} · {o.ciclos} ciclos · {fmt(o.horas)} de sono</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">Informe um horário válido.</p>
      )}
      <p className="note">Considera ciclos de cerca de 90 min e 15 min para adormecer, ambos variam de pessoa para pessoa. A meta para adultos é 7 horas ou mais, em horário regular.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ dinheiro */
function Dinheiro({ onAsk }: { onAsk: Ask }) {
  const [renda, setRenda] = useState("4000");
  const [meta, setMeta] = useState("20000");
  const [mensal, setMensal] = useState("600");
  const [taxa, setTaxa] = useState("0.7");
  const [custo, setCusto] = useState("2500");

  const rd = num(renda), mt = num(meta), ms = num(mensal), tx = num(taxa), cs = num(custo);
  const b = rd && rd > 0 ? calc.orcamento503020(rd) : null;
  const taxaM = tx !== null && tx >= 0 && tx <= 5 ? tx / 100 : 0;
  const meses = mt && ms && mt > 0 && ms > 0 ? calc.mesesParaMeta(mt, ms, taxaM) : null;
  const serie = meses && meses <= 240 && ms ? calc.serieJuros(0, ms, taxaM, meses) : null;

  return (
    <section className="inst" aria-label="Planejamento financeiro">
      <h3>Dinheiro</h3>
      <h4>Orçamento 50/30/20</h4>
      <div className="form"><Num label="Renda líquida mensal" unit="R$" value={renda} onChange={setRenda} min={0} /></div>
      {b && (
        <Donut
          label={`Orçamento: essenciais ${calc.brl(b.essenciais)}, desejos ${calc.brl(b.desejos)}, futuro ${calc.brl(b.futuro)}`}
          center={calc.brl(rd!).replace(",00", "")}
          sub="por mês"
          parts={[
            { label: `Essenciais ${calc.brl(b.essenciais)}`, value: 50, tone: 1 },
            { label: `Desejos ${calc.brl(b.desejos)}`, value: 30, tone: 2 },
            { label: `Futuro ${calc.brl(b.futuro)}`, value: 20, tone: 3 },
          ]}
        />
      )}

      <h4>Quanto tempo para chegar à meta</h4>
      <div className="form">
        <Num label="Meta" unit="R$" value={meta} onChange={setMeta} min={0} />
        <Num label="Guardo por mês" unit="R$" value={mensal} onChange={setMensal} min={0} />
        <Num label="Rendimento mensal" unit="%" value={taxa} onChange={setTaxa} min={0} max={5} step={0.1} />
      </div>
      {meses === null ? (
        <p className="empty">Informe meta e valor mensal maiores que zero.</p>
      ) : meses > 240 ? (
        <p className="empty">Mais de 20 anos neste ritmo. Aumente o valor mensal ou reduza a meta.</p>
      ) : (
        <>
          <p className="big-read">
            <b>{meses}</b> {meses === 1 ? "mês" : "meses"}{meses >= 12 ? ` (${(meses / 12).toFixed(1).replace(".", ",")} anos)` : ""}
          </p>
          {serie && (
            <LineChart
              label={`Saldo ao longo de ${meses} meses, chegando a ${calc.brl(serie[serie.length - 1].y)}`}
              xLabel="meses"
              yFmt={(v) => (v >= 1000 ? `${Math.round(v / 1000)} mil` : String(Math.round(v)))}
              guide={{ y: mt!, label: "meta" }}
              series={[{ name: "Saldo", pts: serie, tone: 1 }]}
            />
          )}
        </>
      )}

      <h4>Reserva de emergência</h4>
      <div className="form"><Num label="Custo mensal essencial" unit="R$" value={custo} onChange={setCusto} min={0} /></div>
      {cs && cs > 0 ? (
        <p className="big-read">
          3 meses <b>{calc.brl(calc.reservaEmergencia(cs, 3))}</b> · 6 meses <b>{calc.brl(calc.reservaEmergencia(cs, 6))}</b>
        </p>
      ) : null}
      <p className="note">Educativo, sem promessa de retorno. Rendimento real varia e não é garantido.</p>
      <button className="ask" onClick={() => onAsk("financas", `Minha renda é ${renda} reais por mês, custo essencial de ${custo} e quero juntar ${meta} guardando ${mensal} por mês. Revise meu plano e aponte riscos.`)}>
        Revisar meu plano com o MAXIMUS
      </button>
    </section>
  );
}

/* ------------------------------------------------------------------ revisão espaçada */
function Revisao() {
  const hoje = new Date();
  const iso = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, "0")}-${String(hoje.getDate()).padStart(2, "0")}`;
  const [inicio, setInicio] = useState(iso);
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(inicio);
  const lista = valido ? calc.revisoes(inicio) : [];
  const com = useMemo(() => calc.curvaRetencao(60, true), []);
  const sem = useMemo(() => calc.curvaRetencao(60, false), []);
  const br = (d: string) => d.split("-").reverse().join("/");
  return (
    <section className="inst" aria-label="Agenda de revisão espaçada">
      <h3>Revisão espaçada</h3>
      <label className="field">
        <span>Dia em que você estudou o assunto</span>
        <input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} />
      </label>
      {valido && (
        <ol className="reviews">
          {lista.map((r) => (
            <li key={r.dias}>
              <b>{br(r.data)}</b>
              <span>revisão em {r.dias} {r.dias === 1 ? "dia" : "dias"}</span>
            </li>
          ))}
        </ol>
      )}
      <LineChart
        label="Curva de esquecimento ilustrativa: sem revisão a retenção cai rápido; com revisões espaçadas ela se mantém alta por mais tempo"
        xLabel="dias"
        yFmt={(v) => `${Math.round(v)}%`}
        series={[
          { name: "Com revisões", pts: com, tone: 1 },
          { name: "Sem revisão", pts: sem, tone: 3 },
        ]}
      />
      <p className="note">Gráfico ilustrativo (modelo exponencial simples), não uma medição sua. O efeito do espaçamento em si é bem documentado. Na revisão, tente lembrar sem olhar o material.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ respiração */
const PADROES = {
  suspiro: { nome: "Suspiro cíclico", desc: "Duas inspirações pelo nariz e uma expiração longa. Ótimo para baixar a tensão.", fases: [["Inspire pelo nariz", 2, 1], ["Inspire mais um pouco", 1, 1], ["Expire devagar pela boca", 6, 0.55]] },
  caixa: { nome: "Respiração em caixa", desc: "Quatro tempos iguais. Ajuda a focar antes de algo importante.", fases: [["Inspire", 4, 1], ["Segure", 4, 1], ["Expire", 4, 0.55], ["Segure vazio", 4, 0.55]] },
  quatro78: { nome: "4-7-8", desc: "Expiração bem longa, usada para desacelerar antes de dormir.", fases: [["Inspire", 4, 1], ["Segure", 7, 1], ["Expire", 8, 0.55]] },
} as const;
type Padrao = keyof typeof PADROES;

function Respiracao() {
  const [padrao, setPadrao] = useState<Padrao>("suspiro");
  const [on, setOn] = useState(false);
  const [fase, setFase] = useState(0);
  const [resta, setResta] = useState(0);
  const [total, setTotal] = useState(0);
  const faseRef = useRef(0);
  const restaRef = useRef(0);
  const p = PADROES[padrao];

  useEffect(() => {
    if (!on) return;
    const id = setInterval(() => {
      setTotal((t) => t + 1);
      restaRef.current -= 1;
      if (restaRef.current <= 0) {
        faseRef.current = (faseRef.current + 1) % p.fases.length;
        restaRef.current = p.fases[faseRef.current][1];
        setFase(faseRef.current);
      }
      setResta(restaRef.current);
    }, 1000);
    return () => clearInterval(id);
  }, [on, p]);

  const start = () => {
    faseRef.current = 0;
    restaRef.current = p.fases[0][1];
    setFase(0);
    setResta(restaRef.current);
    setTotal(0);
    setOn(true);
  };
  const stop = () => {
    setOn(false);
    setFase(0);
  };
  const atual = p.fases[fase];
  const escala = on ? atual[2] : 0.55;
  const mm = String(Math.floor(total / 60)).padStart(2, "0");
  const ss = String(total % 60).padStart(2, "0");

  return (
    <section className="inst" aria-label="Guia de respiração">
      <h3>Respiração guiada</h3>
      <div className="chips" role="group" aria-label="Padrão">
        {(Object.keys(PADROES) as Padrao[]).map((k) => (
          <button key={k} aria-pressed={padrao === k} className={padrao === k ? "on" : ""} onClick={() => { setPadrao(k); stop(); }}>
            {PADROES[k].nome}
          </button>
        ))}
      </div>
      <p className="lead">{p.desc}</p>
      <div className="breath" aria-hidden="true">
        <i className="orb" ref={estilo({ transform: `scale(${escala})`, "transition-duration": `${on ? atual[1] : 0.6}s` })} />
        <i className="orb-ring" />
      </div>
      <p className="breath-text" role="status" aria-live="polite">
        {on ? (
          <>
            <b>{atual[0]}</b> <span>{resta}</span>
          </>
        ) : (
          "Pronto quando você estiver"
        )}
      </p>
      <p className="note">Tempo: {mm}:{ss} · meta de 5 minutos</p>
      <button className="ask" onClick={on ? stop : start}>
        {on ? "Parar" : "Começar"}
      </button>
      <p className="note">Se sentir tontura, volte a respirar normalmente. É apoio ao bem-estar, não tratamento de ansiedade ou outras condições.</p>
    </section>
  );
}

/* ------------------------------------------------------------------ roda da vida */
function Roda({ roda, onRoda, onAsk }: { roda: Record<string, number>; onRoda: (a: string, v: number) => void; onAsk: Ask }) {
  // áreas ainda sem nota começam em 5 (neutro) e não entram na análise de "mais baixa"
  const axes = RODA_AREAS.map((a) => ({ label: a, value: roda[a] ?? 5, nota: roda[a] !== undefined }));
  const avaliadas = axes.filter((a) => a.nota);
  const media = avaliadas.reduce((s, a) => s + a.value, 0) / (avaliadas.length || 1);
  const baixa = [...avaliadas].sort((a, b) => a.value - b.value)[0];
  return (
    <section className="inst" aria-label="Roda da Vida">
      <h3>Roda da Vida</h3>
      <p className="lead">Dê uma nota de 0 a 10 a cada área, pela sua percepção de hoje. Áreas sem nota aparecem em 5. Fica salvo neste navegador.</p>
      <Radar label={`Roda da Vida: ${axes.map((a) => `${a.label} ${a.value}`).join(", ")}`} axes={axes} />
      <ul className="sliders">
        {axes.map((a) => (
          <li key={a.label}>
            <label>
              <span>{a.label}</span>
              <input type="range" min={0} max={10} step={1} value={a.value} onChange={(e) => onRoda(a.label, Number(e.target.value))} aria-valuetext={`${a.value} de 10`} />
              <b>{a.value}</b>
            </label>
          </li>
        ))}
      </ul>
      {baixa && (
        <>
          <p className="big-read">
            Média das avaliadas <b>{media.toFixed(1).replace(".", ",")}</b> · mais baixa: <b>{baixa.label}</b> ({baixa.value})
          </p>
          <button className="ask" onClick={() => onAsk("jarvis", `Minha Roda da Vida: ${axes.map((a) => `${a.label} ${a.value}`).join(", ")}. A área mais baixa é ${baixa.label}. Qual deve ser minha prioridade e qual o primeiro passo desta semana?`)}>
            Pedir prioridade ao MAXIMUS
          </button>
        </>
      )}
    </section>
  );
}
