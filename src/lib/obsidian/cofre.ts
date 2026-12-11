import { AGENTS } from "../agents";
import { METODOS_AGENTE, DOUTRINA } from "../agentesMetodo";
import { CANAIS, checklistCanal, type TipoCanal } from "../fabrica/canais";
import { criarZip, type ArquivoZip } from "../fabrica/zip";
import { ANDARES, agentesDoAndar } from "../operacao";
import { LIBRARY } from "../library";
import { MODES } from "../modes";
import { MODO_DO_AGENTE } from "../ordens";
import type { Projeto } from "../fabrica/projeto";
import type { Goal } from "../security";
import type { Task } from "../store";

/**
 * Segundo cérebro: monta um cofre do Obsidian (pasta de arquivos .md) com o que o MAXIMUS sabe e o que você construiu.
 * Só usa recursos do núcleo do Obsidian (links [[ ]], propriedades, tags, modelos, notas diárias, grafo), então abre
 * sem instalar plugin nenhum. Nada de chave, token, contato de cliente nem perfil pessoal entra no cofre.
 */
export type ArquivoCofre = { caminho: string; texto: string };
export type EntradaCofre = { goals: readonly Goal[]; tarefas: readonly Task[]; projeto: Projeto; agora: Date };

const PROIBIDOS = /[\\/:*?"<>|#^[\]]/g;
/** Nome de nota válido no Windows, macOS e Linux e que não quebra um link [[ ]]. */
export const nomeNota = (t: string, max = 80) => t.replace(PROIBIDOS, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "").slice(0, max).trim() || "Sem título";

const yaml = (v: string) => JSON.stringify(v);
const props = (o: Record<string, string | string[]>) =>
  `---\n${Object.entries(o)
    .map(([k, v]) => (Array.isArray(v) ? `${k}: [${v.map(yaml).join(", ")}]` : `${k}: ${yaml(v)}`))
    .join("\n")}\n---\n`;
const lista = (xs: readonly string[]) => xs.map((x) => `- ${x}`).join("\n");
const dia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Texto seu pode ter [[ ]]: isso criaria links falsos no grafo. Troca por colchetes soltos em tudo que veio de você. */
const neutro = <T,>(v: T): T => JSON.parse(JSON.stringify(v), (_k, x) => (typeof x === "string" ? x.replace(/\[\[/g, "[ [").replace(/\]\]/g, "] ]") : x)) as T;

export function montarCofre(entrada: EntradaCofre): ArquivoCofre[] {
  const e: EntradaCofre = { goals: neutro(entrada.goals), tarefas: neutro(entrada.tarefas), projeto: neutro(entrada.projeto), agora: entrada.agora };
  const out: ArquivoCofre[] = [];
  const usados = new Set<string>();
  /** Reserva um nome único de nota; devolve o nome. */
  const reservar = (base: string) => {
    let n = nomeNota(base);
    let i = 2;
    while (usados.has(n.toLowerCase())) n = `${nomeNota(base, 70)} (${i++})`;
    usados.add(n.toLowerCase());
    return n;
  };
  const nota = (pasta: string, nome: string, texto: string) => out.push({ caminho: `${pasta ? pasta + "/" : ""}${nome}.md`, texto });
  const hoje = dia(e.agora);

  // nomes fixos primeiro, para os links de todos os outros apontarem para eles
  const N = { home: reservar("MAXIMUS"), uso: reservar("Como usar este cofre"), agentes: reservar("Agentes"), modos: reservar("Modos"), biblioteca: reservar("Biblioteca"), canais: reservar("Canais"), fabrica: reservar("Fábrica"), metas: reservar("Metas"), tarefas: reservar("Tarefas"), diario: reservar(hoje) };
  const nomeAgente: Record<string, string> = {};
  for (const id of Object.keys(AGENTS)) nomeAgente[id] = reservar(AGENTS[id].name);
  const nomeModo: Record<string, string> = {};
  for (const m of MODES) nomeModo[m.id] = reservar(`Modo ${m.nome}`);
  const nomeLivro: Record<string, string> = {};
  for (const l of LIBRARY) nomeLivro[l.id] = reservar(l.titulo);
  const nomeCanal: Record<TipoCanal, string> = { dark: reservar(CANAIS.dark.nome), historia: reservar(CANAIS.historia.nome) };
  const L = (n: string) => `[[${n}]]`;

  /* ------------------------------------------------------------ início */
  nota("", N.home, `${props({ tipo: "mapa", tags: ["maximus", "mapa"] })}# MAXIMUS: segundo cérebro

Este cofre é a memória organizada do MAXIMUS: quem são os agentes e como pensam, o que ele estuda, o que você está criando e o que está combinado. Abra o grafo para ver tudo ligado.

- ${L(N.agentes)}: os especialistas, o método de cada um e quando eles chamam você
- ${L(N.modos)}: as áreas da vida e as referências de cada uma
- ${L(N.biblioteca)}: o acervo de livros e diretrizes, com o que aplicar
- ${L(N.canais)}: método para canais sem rosto e de história
- ${L(N.fabrica)}: seus estudos, roteiros, e-books e cursos
- ${L(N.metas)} e ${L(N.tarefas)}: o que está em andamento
- ${L(N.uso)}: como abrir, ligar e manter este cofre
- ${L(N.diario)}: a nota de hoje

Gerado em ${hoje}.
`);

  nota("", N.uso, `${props({ tipo: "guia", tags: ["maximus", "guia"] })}# Como usar este cofre

1. **Abrir:** descompacte o arquivo .zip, abra o Obsidian, escolha “Abrir pasta como cofre” e selecione a pasta.
2. **Conexões:** os links [[assim]] ligam as notas; o painel Backlinks mostra quem aponta para a nota aberta e o Grafo mostra o mapa inteiro. As propriedades no topo de cada nota (tipo, área, tags) servem para filtrar.
3. **Escrever:** crie notas novas na Caixa de entrada. Use os modelos da pasta Modelos (plugin “Modelos” do núcleo, já configurado) e a nota diária.
4. **Voltar ao MAXIMUS:** no MAXIMUS, em Império > Conexões > Obsidian, importe as notas .md que quiser que ele leia. Com a Ponte do PC apontando para esta pasta, ele lê o cofre inteiro de uma vez. A memória dele só usa o que você mandar ler.
5. **Privacidade:** o cofre não leva chaves, tokens, contatos de clientes nem o seu perfil. Notas que você escrever aqui ficam no seu computador; só vão para o MAXIMUS quando você importar.

## Como o MAXIMUS pensa
${DOUTRINA}
`);

  /* ------------------------------------------------------------ agentes */
  nota("Agentes", N.agentes, `${props({ tipo: "índice", tags: ["maximus", "agentes"] })}# Agentes

${ANDARES.map((a) => {
    const ids = agentesDoAndar(a.area);
    return ids.length ? `## ${a.nome} (${a.area})\n${ids.map((id) => `- ${L(nomeAgente[id])}: ${AGENTS[id].mission.split(". ")[0]}.`).join("\n")}` : "";
  })
    .filter(Boolean)
    .join("\n\n")}

${DOUTRINA}
`);
  for (const [id, a] of Object.entries(AGENTS)) {
    const m = METODOS_AGENTE[id];
    const colegas = Object.keys(AGENTS).filter((x) => x !== id && AGENTS[x].area === a.area);
    nota("Agentes", nomeAgente[id], `${props({ tipo: "agente", id, area: a.area, tags: ["maximus", "agente"] })}# ${a.name}

**Área:** ${a.area}
**Missão:** ${a.mission}

## Como pensa
${m ? m.pensa.map((p, i) => `${i + 1}. ${p}`).join("\n") : "- (sem método registrado)"}

## O que entrega
${m?.entrega ?? ""}

## Confere antes de entregar
${m ? lista(m.verifica) : ""}

## Quando chama você
${m?.escala ?? ""}

## Ligações
- Área do conhecimento: ${L(nomeModo[MODO_DO_AGENTE[id] ?? "jarvis"])}
${colegas.length ? `- Trabalha junto com: ${colegas.map((c) => L(nomeAgente[c])).join(", ")}` : ""}
- Voltar para ${L(N.agentes)}
`);
  }

  /* ------------------------------------------------------------ modos */
  nota("Modos", N.modos, `${props({ tipo: "índice", tags: ["maximus", "modos"] })}# Modos

${MODES.map((m) => `- ${L(nomeModo[m.id])}: ${m.funcao}`).join("\n")}
`);
  for (const m of MODES) {
    const agentes = Object.keys(AGENTS).filter((id) => (MODO_DO_AGENTE[id] ?? "jarvis") === m.id);
    const livros = LIBRARY.filter((l) => l.modos.includes(m.id));
    nota("Modos", nomeModo[m.id], `${props({ tipo: "modo", id: m.id, tags: ["maximus", "modo"] })}# ${m.nome}

${m.funcao}

## Foco
${m.foco}

## Referências
${lista(m.referencias)}

## Perguntas para começar
${lista(m.atalhos)}

## Ligações
${agentes.length ? `- Agentes: ${agentes.map((id) => L(nomeAgente[id])).join(", ")}` : ""}
${livros.length ? `- Acervo: ${livros.map((l) => L(nomeLivro[l.id])).join(", ")}` : ""}
- Voltar para ${L(N.modos)}
`);
  }

  /* ------------------------------------------------------------ biblioteca */
  nota("Biblioteca", N.biblioteca, `${props({ tipo: "índice", tags: ["maximus", "biblioteca"] })}# Biblioteca

${LIBRARY.map((l) => `- ${L(nomeLivro[l.id])}, ${l.autor} (${l.tipo})`).join("\n")}
`);
  for (const l of LIBRARY) {
    nota("Biblioteca", nomeLivro[l.id], `${props({ tipo: l.tipo, autor: l.autor, ano: l.ano, tags: ["maximus", "biblioteca", l.tipo] })}# ${l.titulo}

*${l.autor}, ${l.ano}*

${l.resumo}

## Ideias
${lista(l.ideias)}

## Como aplicar
${l.aplicar}

## Ligações
${l.modos.length ? `- Áreas: ${l.modos.map((m) => L(nomeModo[m])).join(", ")}` : ""}
- Voltar para ${L(N.biblioteca)}
`);
  }

  /* ------------------------------------------------------------ canais */
  nota("Canais", N.canais, `${props({ tipo: "índice", tags: ["maximus", "canais"] })}# Canais

- ${L(nomeCanal.historia)}
- ${L(nomeCanal.dark)}

Antes de publicar, rode a checagem de roteiro na Fábrica do MAXIMUS (aba Canais).
`);
  for (const t of ["historia", "dark"] as const) {
    const p = CANAIS[t];
    nota("Canais", nomeCanal[t], `${props({ tipo: "canal", canal: t, tags: ["maximus", "canal", t] })}# ${p.nome}

${p.resumo}

## Formatos
${lista(p.formatos)}

## Estrutura do vídeo
${p.estrutura.map((x) => `- **${x.parte}** (${x.peso}%): ${x.dica}`).join("\n")}

## Pesquisa e fontes
${lista(p.pesquisa)}

## Produção
${lista(p.producao)}

## Riscos e regras
${lista(p.riscos)}

## O que medir
${lista(p.metricas)}

## Erros comuns
${lista(p.erros)}

## Checklist
${checklistCanal(t).map((x) => `- [ ] ${x}`).join("\n")}

Voltar para ${L(N.canais)} · ${L(nomeAgente.solis)} · ${L(nomeAgente.royal)} · ${L(nomeAgente.knight)}
`);
  }

  /* ------------------------------------------------------------ fábrica */
  const { projeto: pr } = e;
  const estudos = pr.estudos.lista;
  const nomesEstudo = estudos.map((s) => reservar(`Estudo ${s.nome}`));
  const ebook = pr.ebook;
  const nomesCap = ebook.capitulos.filter((c) => c.titulo.trim()).map((c, i) => reservar(`${String(i + 1).padStart(2, "0")} ${c.titulo}`));
  const capsComTitulo = ebook.capitulos.filter((c) => c.titulo.trim());
  const temRoteiro = pr.roteiro.texto.trim().length > 0;
  const nomeRoteiro = temRoteiro ? reservar("Roteiro atual") : "";
  const temCurso = pr.curso.modulos.length > 0;
  const nomeCurso = temCurso ? reservar(`Curso ${pr.curso.nome || "sem nome"}`) : "";
  const nomeLivroProj = capsComTitulo.length ? reservar(`E-book ${ebook.titulo || "sem título"}`) : "";

  nota("Fábrica", N.fabrica, `${props({ tipo: "índice", tags: ["maximus", "fabrica"] })}# Fábrica

${estudos.length ? `## Estudos de conteúdo\n${nomesEstudo.map((n) => `- ${L(n)}`).join("\n")}\n` : "Nenhum estudo guardado ainda.\n"}
${temRoteiro ? `## Roteiro\n- ${L(nomeRoteiro)}\n` : ""}
${nomeLivroProj ? `## E-book\n- ${L(nomeLivroProj)}\n` : ""}
${temCurso ? `## Curso\n- ${L(nomeCurso)}\n` : ""}
Ferramentas: ${L(nomeCanal.historia)}, ${L(nomeCanal.dark)}, ${L(nomeAgente.colosso)}, ${L(nomeAgente.royal)}, ${L(nomeAgente.courage)}.
`);
  estudos.forEach((s, i) => {
    nota("Fábrica/Estudos", nomesEstudo[i], `${props({ tipo: "estudo", origem: s.origem, data: s.criadoEm, videos: String(s.n), tags: ["maximus", "estudo"] })}# ${s.nome}

${lista(s.licoes)}
${s.titulosTop.length ? `\n## Títulos que mais renderam\n${lista(s.titulosTop.map((t) => `${t.titulo} (${t.views.toLocaleString("pt-BR")} views)`))}\n` : ""}
Amostra de ${s.n} vídeos. As lições mostram padrões da amostra e não provam a causa do sucesso. Voltar para ${L(N.fabrica)}.
`);
  });
  if (temRoteiro) nota("Fábrica", nomeRoteiro, `${props({ tipo: "roteiro", tema: pr.roteiro.tema, tags: ["maximus", "roteiro"] })}# Roteiro atual

**Tema:** ${pr.roteiro.tema || "(sem tema)"} · ${pr.roteiro.duracao} s · ${pr.roteiro.plataforma}

${pr.roteiro.texto}

Voltar para ${L(N.fabrica)}.
`);
  if (nomeLivroProj) {
    nota("Fábrica/E-book", nomeLivroProj, `${props({ tipo: "ebook", tags: ["maximus", "ebook"] })}# ${ebook.titulo || "E-book"}

${ebook.subtitulo ? `*${ebook.subtitulo}*\n\n` : ""}${ebook.promessa ? `**Promessa:** ${ebook.promessa}\n\n` : ""}## Capítulos
${nomesCap.map((n) => `- ${L(n)}`).join("\n")}

Voltar para ${L(N.fabrica)}.
`);
    capsComTitulo.forEach((c, i) => nota("Fábrica/E-book", nomesCap[i], `${props({ tipo: "capítulo", livro: ebook.titulo, tags: ["maximus", "ebook"] })}# ${c.titulo}\n\n${c.resumo ? `> ${c.resumo}\n\n` : ""}${c.texto || "(ainda sem texto)"}\n\nLivro: ${L(nomeLivroProj)}${nomesCap[i + 1] ? ` · Próximo: ${L(nomesCap[i + 1])}` : ""}\n`));
  }
  if (temCurso)
    nota("Fábrica", nomeCurso, `${props({ tipo: "curso", tags: ["maximus", "curso"] })}# ${pr.curso.nome || "Curso"}

${pr.curso.resultado ? `**Resultado para o aluno:** ${pr.curso.resultado}\n\n` : ""}${pr.curso.modulos.map((m, i) => `## Módulo ${i + 1}: ${m.titulo}\n${m.objetivo}\n\n${m.aulas.map((a) => `- ${a.titulo} (${a.formato}, ${a.minutos} min)`).join("\n")}`).join("\n\n")}

Voltar para ${L(N.fabrica)}.
`);

  /* ------------------------------------------------------------ metas e tarefas */
  nota("Metas e tarefas", N.metas, `${props({ tipo: "metas", tags: ["maximus", "metas"] })}# Metas

${e.goals.length ? e.goals.map((g) => `- [ ] **${g.area || "Geral"}:** ${g.texto}`).join("\n") : "Nenhuma meta aberta no MAXIMUS."}

Ver também ${L(N.tarefas)} e ${L(nomeAgente.invictus)}.
`);
  const abertas = [...e.tarefas].filter((t) => !t.feito).sort((a, b) => (a.data + (a.hora ?? "")).localeCompare(b.data + (b.hora ?? "")));
  nota("Metas e tarefas", N.tarefas, `${props({ tipo: "tarefas", tags: ["maximus", "tarefas"] })}# Tarefas

${abertas.length ? abertas.slice(0, 100).map((t) => `- [ ] ${t.data}${t.hora ? ` ${t.hora}` : ""} ${t.texto}`).join("\n") : "Nenhuma tarefa aberta."}

Ver também ${L(N.metas)} e ${L(nomeAgente.concordia)}.
`);

  /* ------------------------------------------------------------ diário, modelos, entrada */
  nota("Diário", N.diario, `${props({ tipo: "diário", data: hoje, tags: ["diario"] })}# ${hoje}

## Três prioridades
- [ ] 
- [ ] 
- [ ] 

## O que aprendi


## O que fazer amanhã


Voltar para ${L(N.home)}.
`);
  const modelo = (nome: string, corpo: string) => nota("Modelos", nome, corpo);
  modelo("Nota diária", `---\ntipo: "diário"\ndata: {{date:YYYY-MM-DD}}\ntags: ["diario"]\n---\n# {{date:YYYY-MM-DD}}\n\n## Três prioridades\n- [ ] \n- [ ] \n- [ ] \n\n## O que aprendi\n\n## O que fazer amanhã\n`);
  modelo("Nota de estudo", `---\ntipo: "estudo"\nfonte: ""\ndata: {{date:YYYY-MM-DD}}\ntags: ["estudo"]\n---\n# {{title}}\n\n## Em uma frase\n\n## Ideias que seguram o resto\n\n## Perguntas para testar (sem olhar)\n- \n\n## Ligações\n- [[${N.biblioteca}]]\n`);
  modelo("Roteiro de vídeo", `---\ntipo: "roteiro"\ncanal: ""\ndata: {{date:YYYY-MM-DD}}\ntags: ["roteiro"]\n---\n# {{title}}\n\n## Gancho (até 15 s)\n\n## Contexto\n\n## Desenvolvimento (fato + fonte, sempre)\n\n## O que é incerto\n\n## Fechamento e fontes\n\n## Checklist\n- [ ] Citações com fonte\n- [ ] Imagens e trilha com licença\n- [ ] Ninguém acusado sem fonte\n\nMétodo: [[${nomeCanal.historia}]] · [[${nomeCanal.dark}]]\n`);
  modelo("Ideia", `---\ntipo: "ideia"\ndata: {{date:YYYY-MM-DD}}\ntags: ["ideia"]\n---\n# {{title}}\n\n## O problema que resolve\n\n## Para quem\n\n## Menor teste possível\n\n## Próximo passo\n`);
  modelo("Revisão semanal", `---\ntipo: "revisão"\ndata: {{date:YYYY-MM-DD}}\ntags: ["revisao"]\n---\n# Revisão da semana de {{date:YYYY-MM-DD}}\n\n## O que funcionou\n\n## O que não funcionou\n\n## O que corto\n\n## Três ordens para a próxima semana\n1. \n2. \n3. \n\nAgentes: [[${nomeAgente.prime}]] · [[${nomeAgente.honor}]]\n`);
  nota("Caixa de entrada", "Leia-me", `${props({ tipo: "guia", tags: ["maximus"] })}# Caixa de entrada\n\nNotas novas nascem aqui. Quando amadurecerem, mova para a pasta certa e ligue com [[ ]] às notas que já existem.\n`);

  /* ------------------------------------------------------------ configuração do Obsidian (só núcleo) */
  const json = (o: unknown) => JSON.stringify(o, null, 2) + "\n";
  const cor = (rgb: number) => ({ a: 1, rgb });
  out.push({ caminho: ".obsidian/app.json", texto: json({ alwaysUpdateLinks: true, newFileLocation: "folder", newFileFolderPath: "Caixa de entrada", attachmentFolderPath: "Anexos", useMarkdownLinks: false }) });
  out.push({ caminho: ".obsidian/core-plugins.json", texto: json(["file-explorer", "global-search", "switcher", "graph", "backlink", "outgoing-link", "tag-pane", "page-preview", "daily-notes", "templates", "note-composer", "command-palette", "outline", "word-count", "properties", "canvas"]) });
  out.push({ caminho: ".obsidian/daily-notes.json", texto: json({ folder: "Diário", format: "YYYY-MM-DD", template: "Modelos/Nota diária" }) });
  out.push({ caminho: ".obsidian/templates.json", texto: json({ folder: "Modelos" }) });
  out.push({
    caminho: ".obsidian/graph.json",
    texto: json({
      "collapse-filter": true,
      search: "",
      showTags: false,
      showAttachments: false,
      hideUnresolved: false,
      showOrphans: true,
      colorGroups: [
        { query: "path:Agentes", color: cor(0xe6bb5a) },
        { query: "path:Modos", color: cor(0x4a6fd8) },
        { query: "path:Biblioteca", color: cor(0x8a2a3c) },
        { query: "path:Canais", color: cor(0x3fa88a) },
        { query: "path:Fábrica", color: cor(0xd8d8d8) },
      ],
    }),
  });
  return out;
}

/** Pasta raiz dentro do .zip: ao descompactar, sai uma pasta pronta para abrir como cofre. */
export const RAIZ_COFRE = "MAXIMUS-cofre";

export function cofreParaZip(arquivos: readonly ArquivoCofre[]): Uint8Array {
  const enc = new TextEncoder();
  const z: ArquivoZip[] = arquivos.map((a) => ({ nome: `${RAIZ_COFRE}/${a.caminho}`, dados: enc.encode(a.texto) }));
  return criarZip(z);
}
