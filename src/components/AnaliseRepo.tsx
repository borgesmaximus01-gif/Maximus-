"use client";

import { useMemo, useState } from "react";
import { ciclos, construir, impacto, limites, semImportador, testesAfetados, type Arquivo } from "@/lib/analiseCodigo";

const IGNORAR = /(^|\/)(node_modules|\.next|\.git|dist|build|coverage|vendor|public)\//;
const CODIGO = /\.(ts|tsx|js|jsx|mjs|mts)$/;

/** Vibe Coder: análise estrutural de uma pasta de projeto escolhida por você. Os arquivos são lidos aqui no navegador e não são enviados. */
export default function AnaliseRepo() {
  const [arqs, setArqs] = useState<Arquivo[]>([]);
  const [sel, setSel] = useState("");
  const [msg, setMsg] = useState("");
  const g = useMemo(() => (arqs.length ? construir(arqs) : null), [arqs]);
  const ci = useMemo(() => (g ? ciclos(g) : []), [g]);
  const orf = useMemo(() => (g ? semImportador(g) : []), [g]);
  const imp = useMemo(() => (g && sel ? impacto(g, sel) : []), [g, sel]);
  const tes = useMemo(() => (g && sel ? testesAfetados(g, sel) : []), [g, sel]);

  async function carregar(files: FileList | null) {
    if (!files?.length) return;
    setMsg("Lendo…");
    const lista: Arquivo[] = [];
    let bytes = 0;
    for (const f of Array.from(files)) {
      const p = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const rel = p.split("/").slice(1).join("/") || p; // tira o nome da pasta raiz
      if (!CODIGO.test(rel) || IGNORAR.test(rel) || f.size > 500_000) continue;
      bytes += f.size;
      if (bytes > 30_000_000 || lista.length >= 5000) break;
      lista.push({ path: rel, texto: await f.text() });
    }
    setArqs(lista);
    setSel("");
    setMsg(lista.length ? `${lista.length} arquivos de código lidos.` : "Nenhum arquivo .ts/.tsx/.js encontrado nessa pasta.");
  }

  return (
    <article className="cartao-conexao" aria-label="Análise do repositório">
      <header><h3>Vibe Coder: análise do projeto</h3>{g && <span className="selo">{g.arquivos.length} arquivos</span>}</header>
      <p>Escolha a pasta de um projeto TypeScript/JavaScript. Eu monto o mapa de dependências e mostro, para um arquivo, tudo que quebra se ele mudar e quais testes rodar. A leitura é no seu navegador; nada é enviado. {limites}</p>
      <input type="file" aria-label="Pasta do projeto" {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} multiple onChange={(e) => void carregar(e.target.files)} />
      {msg && <p role="status">{msg}</p>}
      {g && (
        <>
          <div className="linha-form">
            <label htmlFor="ar-arq">Arquivo a mudar</label>
            <select id="ar-arq" value={sel} onChange={(e) => setSel(e.target.value)}>
              <option value="">escolha…</option>
              {g.arquivos.slice().sort().map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          {sel && (
            <>
              <p><strong>{imp.length}</strong> arquivo(s) dependem dele (direta ou indiretamente); <strong>{tes.length}</strong> teste(s) para rodar.</p>
              <ul className="ledger">
                {tes.map((t) => <li key={t}>teste: {t}</li>)}
                {imp.slice(0, 40).map((x) => <li key={x.arquivo}>{"→".repeat(Math.min(3, x.distancia))} {x.arquivo}</li>)}
              </ul>
              <p>Exporta: {(g.exportacoes.get(sel) ?? []).join(", ") || "nada"} · Importa de fora: {(g.externos.get(sel) ?? []).join(", ") || "nada"}</p>
            </>
          )}
          <p>Ciclos de importação: <strong>{ci.length}</strong>{ci.slice(0, 3).map((c) => <code key={c.join()}> [{c.join(" ↔ ")}]</code>)} · Sem importador: <strong>{orf.length}</strong> · Imports não resolvidos: <strong>{g.naoResolvidos.length}</strong></p>
        </>
      )}
    </article>
  );
}
