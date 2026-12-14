import { RAIZ, Sandbox } from "./sandbox";

/**
 * Terminal do ambiente isolado. NÃO é o shell do computador: são comandos próprios, que só enxergam os arquivos do ambiente (pasta /home/pyodide/work no Pyodide).
 * Comandos: pwd cd ls cat echo mkdir touch rm mv cp head tail wc grep find python help. Operadores: `;` `&&` `|` `>` `>>`.
 * Cada comando devolve texto e código de saída; erro de um comando nunca vaza detalhes do computador.
 */
export type SaidaTerminal = { saida: string; codigo: number };

function tokens(linha: string): string[] {
  const t: string[] = [];
  let atual = "";
  let aspas: string | null = null;
  let tem = false;
  for (const c of linha) {
    if (aspas) { if (c === aspas) aspas = null; else atual += c; }
    else if (c === '"' || c === "'") { aspas = c; tem = true; }
    else if (/\s/.test(c)) { if (atual || tem) t.push(atual); atual = ""; tem = false; }
    else if ("|;".includes(c) || c === ">") { if (atual || tem) t.push(atual); atual = ""; tem = false; if (c === ">" && t[t.length - 1] === ">" ) t[t.length - 1] = ">>"; else t.push(c); }
    else if (c === "&") { if (atual.endsWith("&")) { atual = atual.slice(0, -1); if (atual || tem) t.push(atual); atual = ""; tem = false; t.push("&&"); } else atual += c; }
    else atual += c;
  }
  if (aspas) throw new Error("Aspas sem fechar.");
  if (atual || tem) t.push(atual);
  return t;
}
const juntaLinhas = (s: string) => s.replace(/\n$/, "");

type Cmd = (a: string[], entrada: string | null, sb: Sandbox) => Promise<SaidaTerminal> | SaidaTerminal;
const ok = (saida = ""): SaidaTerminal => ({ saida, codigo: 0 });
const erro = (m: string, codigo = 1): SaidaTerminal => ({ saida: m, codigo });
const opcoes = (a: string[]) => ({ flags: new Set(a.filter((x) => /^-[a-zA-Z]+$/.test(x)).flatMap((x) => [...x.slice(1)])), resto: a.filter((x) => !/^-[a-zA-Z]+$/.test(x)) });

const COMANDOS: Record<string, Cmd> = {
  pwd: (_a, _i, sb) => ok(sb.cwd),
  cd: (a, _i, sb) => { sb.irPara(a[0] ?? RAIZ); return ok(); },
  ls: (a, _i, sb) => { const { flags, resto } = opcoes(a); const itens = sb.listar(resto[0] ?? "."); return ok(itens.map((i) => (flags.has("l") ? `${i.pasta ? "d" : "-"} ${String(i.bytes).padStart(8)} ${i.nome}` : `${i.nome}${i.pasta ? "/" : ""}`)).join(flags.has("l") ? "\n" : "  ")); },
  cat: (a, i, sb) => (a.length ? ok(a.map((f) => sb.ler(f)).join("")) : ok(i ?? "")),
  echo: (a) => ok(a.join(" ") + "\n"),
  mkdir: (a, _i, sb) => { for (const p of a.filter((x) => x !== "-p")) sb.criarPasta(p); return ok(); },
  touch: (a, _i, sb) => { for (const p of a) if (!sb.existe(p)) sb.escreverArquivo(p, ""); return ok(); },
  rm: (a, _i, sb) => { const { flags, resto } = opcoes(a); if (!resto.length) return erro("rm: faltou o arquivo."); for (const p of resto) sb.apagar(p, flags.has("r") || flags.has("R")); return ok(); },
  mv: (a, _i, sb) => (a.length === 2 ? (sb.mover(a[0], a[1]), ok()) : erro("mv: use mv origem destino.")),
  cp: (a, _i, sb) => (a.length === 2 ? (sb.copiar(a[0], a[1]), ok()) : erro("cp: use cp origem destino.")),
  head: (a, i, sb) => { const n = Number(a[a.indexOf("-n") + 1]) || 10; const f = a.filter((x, k) => x !== "-n" && a[k - 1] !== "-n")[0]; const t = f ? sb.ler(f) : i ?? ""; return ok(t.split("\n").slice(0, n).join("\n") + "\n"); },
  tail: (a, i, sb) => { const n = Number(a[a.indexOf("-n") + 1]) || 10; const f = a.filter((x, k) => x !== "-n" && a[k - 1] !== "-n")[0]; const t = juntaLinhas(f ? sb.ler(f) : i ?? ""); return ok(t.split("\n").slice(-n).join("\n") + "\n"); },
  wc: (a, i, sb) => { const t = a.length ? sb.ler(a[a.length - 1]) : i ?? ""; return ok(`${t.split("\n").length - (t.endsWith("\n") ? 1 : 0)} ${t.split(/\s+/).filter(Boolean).length} ${new TextEncoder().encode(t).length}\n`); },
  grep: (a, i, sb) => {
    const { flags, resto } = opcoes(a);
    const [pad, ...fs] = resto;
    if (!pad) return erro("grep: faltou o padrão.");
    let re: RegExp;
    try { re = new RegExp(pad, flags.has("i") ? "i" : ""); } catch { return erro("grep: padrão inválido."); }
    const fontes = fs.length ? fs.map((f) => ({ f, t: sb.ler(f) })) : [{ f: "", t: i ?? "" }];
    const out: string[] = [];
    for (const { f, t } of fontes) t.split("\n").forEach((l, k) => { if (re.test(l)) out.push(`${fontes.length > 1 ? `${f}:` : ""}${flags.has("n") ? `${k + 1}:` : ""}${l}`); });
    return { saida: out.join("\n") + (out.length ? "\n" : ""), codigo: out.length ? 0 : 1 };
  },
  find: (a, _i, sb) => {
    const nomeIdx = a.indexOf("-name");
    const padrao = nomeIdx >= 0 ? new RegExp("^" + a[nomeIdx + 1].replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*").replace(/\?/g, ".") + "$") : /.*/;
    const base = a[0] && !a[0].startsWith("-") ? a[0] : ".";
    const out: string[] = [];
    const anda = (d: string) => { for (const it of sb.listar(d)) { const p = `${d === "." ? "." : d}/${it.nome}`; if (padrao.test(it.nome)) out.push(p); if (it.pasta && out.length < 500) anda(p); } };
    anda(base);
    return ok(out.join("\n") + (out.length ? "\n" : ""));
  },
  python: async (a, _i, sb) => {
    const c = a.indexOf("-c");
    let codigo: string; let argv: string[];
    if (c >= 0) { codigo = a[c + 1] ?? ""; argv = ["-c"]; } else if (a[0]) { codigo = sb.ler(a[0]); argv = a; } else return erro("python: informe um arquivo ou -c 'código'.");
    const r = await sb.executar(`__name__ = "__main__"\n${codigo}`, argv);
    return { saida: r.saida + (r.erro ? `${r.saida && !r.saida.endsWith("\n") ? "\n" : ""}${r.erro}\n` : ""), codigo: r.ok ? 0 : 1 };
  },
  help: () => ok("Comandos: pwd cd ls [-l] cat echo mkdir touch rm [-r] mv cp head tail wc grep [-i -n] find [-name] python <arquivo>|-c '<código>' help\nOperadores: ; && | > >>\nÉ um terminal do ambiente isolado, não do seu computador.\n"),
};
COMANDOS.python3 = COMANDOS.python;

export async function executarLinha(sb: Sandbox, linha: string): Promise<SaidaTerminal> {
  if (linha.length > 2000) return erro("Comando longo demais.");
  let tk: string[];
  try { tk = tokens(linha); } catch (e) { return erro((e as Error).message); }
  // divide em instruções por ; e &&
  const instrucoes: { toks: string[]; sep: string }[] = [];
  let atual: string[] = [];
  for (const t of tk) { if (t === ";" || t === "&&") { instrucoes.push({ toks: atual, sep: t }); atual = []; } else atual.push(t); }
  instrucoes.push({ toks: atual, sep: "" });
  let total = "";
  let ult: SaidaTerminal = ok();
  for (const { toks, sep } of instrucoes) {
    if (!toks.length) continue;
    // pipeline e redirecionamento
    const etapas: string[][] = [[]];
    for (const t of toks) { if (t === "|") etapas.push([]); else etapas[etapas.length - 1].push(t); }
    let entrada: string | null = null;
    let r: SaidaTerminal = ok();
    for (const e of etapas) {
      let redir: { op: string; alvo: string } | null = null;
      const i = e.findIndex((t) => t === ">" || t === ">>");
      let args = e;
      if (i >= 0) { if (!e[i + 1]) return { saida: total + "sintaxe: faltou o arquivo depois de >\n", codigo: 2 }; redir = { op: e[i], alvo: e[i + 1] }; args = [...e.slice(0, i), ...e.slice(i + 2)]; }
      const [nome, ...resto] = args;
      const cmd = COMANDOS[nome];
      if (!cmd) { r = erro(`${nome}: comando não existe neste terminal (digite help).\n`, 127); break; }
      try { r = await cmd(resto, entrada, sb); } catch (err) { r = erro(`${nome}: ${err instanceof Error ? err.message.replace(/\/home\/pyodide\/work/g, "~") : "falhou"}\n`); }
      if (redir && r.codigo === 0) { try { sb.escreverArquivo(redir.alvo, r.saida, redir.op === ">>"); r = ok(); } catch (err) { r = erro(`${(err as Error).message}\n`); } }
      entrada = r.saida;
    }
    total += r.saida + (r.saida && !r.saida.endsWith("\n") ? "\n" : "");
    ult = r;
    if (sep === "&&" && r.codigo !== 0) break;
  }
  return { saida: total, codigo: ult.codigo };
}
