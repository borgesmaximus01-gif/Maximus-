/* CLI do ciclo dos agentes. Uso: tsx scripts/ciclo.mts <tick|status|verify|log|selar|chave> [args] */
import path from "node:path";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { Armazem } from "../src/lib/ciclo/armazem";
import { chaveDe } from "../src/lib/ciclo/log";
import { inferirReal } from "../src/lib/ciclo/inferencia";
import { tick } from "../src/lib/ciclo/orquestrador";
import { faseDe } from "../src/lib/ciclo/janela";
import { Controle, Tarefa } from "../src/lib/ciclo/tipos";
import { PAPEIS, existe } from "../src/lib/ciclo/roster";

const dir = path.resolve(process.env.CICLO_DIR ?? "dados");
const [cmd, arg] = process.argv.slice(2);
const abrirArmazem = () => new Armazem(dir, chaveDe(process.env.MAXIMUS_CICLO_CHAVE), process.env.MAXIMUS_CICLO_ABERTO === "1");

/** Controle do dono: arquivo controle.json (relido da origem a cada passo) ou a variável CICLO_PAUSADO=1. */
function lerControle(a: Armazem) {
  try {
    execFileSync("git", ["-C", dir, "fetch", "-q", "origin", "ciclo-dados"], { stdio: "ignore", timeout: 20000 });
    const t = execFileSync("git", ["-C", dir, "show", "origin/ciclo-dados:controle.json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    const c = Controle.parse(JSON.parse(t));
    return process.env.CICLO_PAUSADO === "1" ? { ...c, pausado: true } : c;
  } catch {
    const c = a.controleLocal();
    return process.env.CICLO_PAUSADO === "1" ? { ...c, pausado: true } : c;
  }
}

if (cmd === "chave") {
  console.log(randomBytes(32).toString("hex"));
} else if (cmd === "tick") {
  const a = abrirArmazem();
  const cfg = a.config();
  const r = await tick({ agora: () => new Date(), armazem: a, inferir: inferirReal(process.env, cfg.timeoutMs), controle: async () => lerControle(a), env: process.env, tick: process.env.GITHUB_RUN_ID ? `gh-${process.env.GITHUB_RUN_ID}-${process.env.GITHUB_RUN_ATTEMPT ?? 1}` : undefined });
  console.log(JSON.stringify(r, null, 2));
} else if (cmd === "status") {
  const a = abrirArmazem();
  const f = faseDe(new Date(), a.config());
  const t = a.tarefas();
  console.log(JSON.stringify({ agora: f, agentes: PAPEIS.length, chamadasHoje: a.estado.chamadasHoje, porProvedor: a.estado.porProvedor, tarefas: Object.fromEntries(["pendente", "em_revisao", "revisar", "concluida", "reprovada", "abortada", "cancelada"].map((s) => [s, t.filter((x) => x.status === s).length])), suspensos: a.estado.suspensos, log: { entradas: a.estado.seq, corrente: a.verificar() } }, null, 2));
} else if (cmd === "verify") {
  const r = abrirArmazem().verificar();
  console.log(JSON.stringify(r));
  process.exit(r.ok ? 0 : 1);
} else if (cmd === "log") {
  const a = abrirArmazem();
  const es = arg ? a.logsDoAgente(arg) : a.todosLogs();
  for (const e of es.slice(-50)) {
    const c = a.corpoDe(e);
    console.log(JSON.stringify({ seq: e.seq, ts: e.ts, fase: e.fase, tipo: e.tipo, agente: e.agente, tarefa: e.tarefa, resultado: e.resultado, modelo: e.modelo, fallback: e.fallback, detalhe: e.detalhe, justificativa: c?.justificativa }));
  }
} else if (cmd === "tarefa" && arg && process.argv[4]) {
  const a = abrirArmazem();
  if (!existe(arg)) throw new Error(`agente inexistente: ${arg}`);
  const ts = a.tarefas();
  const t = Tarefa.parse({ id: `dono-${Date.now().toString(36)}`, agente: arg, pedido: process.argv[4], criada: new Date().toISOString(), origem: "dono", critica: process.argv.includes("--critica") });
  a.salvarTarefas([...ts, t]);
  console.log(t.id);
} else if (cmd === "selar" && arg) {
  abrirArmazem().selarArquivo(path.resolve(arg));
  console.log("selado");
} else {
  console.error("uso: tsx scripts/ciclo.mts <tick|status|verify|log [agente]|tarefa <agente> "<pedido>" [--critica]|selar <arquivo>|chave>");
  process.exit(2);
}
