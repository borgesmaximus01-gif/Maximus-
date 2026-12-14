/* Rotinas do dono com o app fechado. Uso: tsx scripts/rotinas.mts <tick|ler>
 * tick: lê o segredo MAXIMUS_ROTINAS (pacote exportado pelo app), mescla com o andamento guardado em CICLO_DIR/rotinas-estado.json (selado), executa o que venceu.
 * ler: imprime o resultado decifrado (rode na SUA máquina, com a chave) para colar em "Importar do servidor" no painel. */
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { chaveDe, abrir, selar } from "../src/lib/ciclo/log";
import { inferirReal } from "../src/lib/ciclo/inferencia";
import { lerPacote, mesclar, rodarNoServidor, type Pacote } from "../src/lib/proativo/servidor";

const dir = path.resolve(process.env.CICLO_DIR ?? "dados");
const arq = path.join(dir, "rotinas-estado.json");
const chave = chaveDe(process.env.MAXIMUS_CICLO_CHAVE);
const PREFIXO = "selado:";
const [cmd] = process.argv.slice(2);

function lerEstado(): { pacote: Pacote; semente: string } | undefined {
  if (!fs.existsSync(arq)) return undefined;
  const t = fs.readFileSync(arq, "utf8").trim();
  const j = (t.startsWith(PREFIXO) ? (chave ? abrir(t.slice(PREFIXO.length), chave) : (() => { throw new Error("arquivo selado e sem MAXIMUS_CICLO_CHAVE"); })()) : JSON.parse(t)) as { pacote: unknown; semente: string };
  return { pacote: lerPacote(JSON.stringify(j.pacote)), semente: j.semente };
}
function gravarEstado(pacote: Pacote, semente: string) {
  if (!chave) throw new Error("sem MAXIMUS_CICLO_CHAVE: recuso gravar a agenda do dono em claro num repositório público");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(arq, PREFIXO + selar({ pacote, semente }, chave) + "\n");
}

if (cmd === "ler") {
  const e = lerEstado();
  if (!e) { console.error("nenhum resultado guardado ainda"); process.exit(1); }
  console.log(JSON.stringify(e.pacote));
} else if (cmd === "tick") {
  const bruto = process.env.MAXIMUS_ROTINAS;
  if (!bruto) { console.log(JSON.stringify({ ok: true, pulou: "segredo MAXIMUS_ROTINAS não definido" })); process.exit(0); }
  const semente = lerPacote(bruto);
  const hash = createHash("sha256").update(bruto).digest("hex");
  const atual = lerEstado();
  // mesmo pacote de antes: segue do andamento guardado; pacote novo: definições novas, andamento das rotinas iguais preservado
  const base = atual ? (atual.semente === hash ? atual.pacote : mesclar(semente, atual.pacote)) : semente;
  const r = await rodarNoServidor(base, { agora: new Date(), inferir: inferirReal(process.env, 25000) });
  gravarEstado(r.pacote, hash);
  // log público: só contagens, nunca o conteúdo
  console.log(JSON.stringify({ ok: true, rotinas: r.pacote.rotinas.length, executadas: r.executadas.length, novosAlertas: r.novosAlertas }));
} else { console.error("uso: tsx scripts/rotinas.mts <tick|ler>"); process.exit(2); }
