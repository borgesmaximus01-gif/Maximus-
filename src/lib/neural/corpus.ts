import { AGENTS } from "../agents";
import { ATLAS } from "../atlas";
import { CATALOGO, GENEROS } from "../catalogo";
import { CURSOS } from "../aula";
import { LIBRARY } from "../library";
import { MODES } from "../modes";
import { CANAIS } from "../fabrica/canais";
import { METODOS_AGENTE } from "../agentesMetodo";
import { passagensDeTexto, type Passagem } from "./memoria";

/** Tudo o que o MAXIMUS já sabe por conta própria (embutido no app). Serve de base para a rede aprender o vocabulário. */
export function passagensDoApp(): Passagem[] {
  const out: Passagem[] = [];
  for (const m of MODES) {
    out.push(...passagensDeTexto({ fonte: "app", titulo: `Modo ${m.nome}` }, `${m.funcao} ${m.foco} Referências: ${m.referencias.join("; ")}.`));
  }
  for (const a of Object.values(AGENTS)) out.push(...passagensDeTexto({ fonte: "app", titulo: `Especialista ${a.name}` }, `${a.area}. ${a.mission}`));
  for (const l of LIBRARY) {
    out.push(...passagensDeTexto({ fonte: "app", titulo: l.titulo }, `${l.titulo}, de ${l.autor} (${l.ano}). ${l.resumo} Ideias: ${l.ideias.join(" ")} Como aplicar: ${l.aplicar}`));
  }
  for (const g of GENEROS) {
    const livros = CATALOGO.filter((l) => l.genero === g.id)
      .map((l) => `${l.titulo}, de ${l.autor}`)
      .join(". ");
    out.push(...passagensDeTexto({ fonte: "app", titulo: `Clássicos: ${g.nome}` }, `Clássicos de ${g.nome}: ${livros}.`, 700));
  }
  for (const a of ATLAS) out.push(...passagensDeTexto({ fonte: "app", titulo: a.titulo }, `${a.titulo} (${a.area}). ${a.fatos.join(" ")} ${a.pergunta}`));
  for (const c of CURSOS) {
    const aula = c.passos.map((p) => `${p.titulo}. ${p.fala}`).join(" ");
    out.push(...passagensDeTexto({ fonte: "app", titulo: `Aula: ${c.titulo}` }, `${c.resumo} ${aula}`));
  }
  for (const [tipo, c] of Object.entries(CANAIS)) {
    out.push(...passagensDeTexto({ fonte: "app", titulo: `Canal ${tipo === "dark" ? "dark (sem rosto)" : "de história"}` }, `${c.resumo} Formatos: ${c.formatos.join("; ")}. Pesquisa: ${c.pesquisa.join(" ")} Produção: ${c.producao.join(" ")} Riscos: ${c.riscos.join(" ")} Erros comuns: ${c.erros.join(" ")}`, 700));
  }
  for (const [id, m] of Object.entries(METODOS_AGENTE)) {
    out.push(...passagensDeTexto({ fonte: "app", titulo: `Método de ${AGENTS[id]?.name ?? id}` }, `${m.pensa.join(". ")}. ${m.entrega} Confira: ${m.verifica.join(" ")} Escalar: ${m.escala}`));
  }
  return out;
}
