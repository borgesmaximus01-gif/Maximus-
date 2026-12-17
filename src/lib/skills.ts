/**
 * Skills nativas: cada habilidade tem gatilhos de intenção, parâmetros e uma função que EXECUTA algo de verdade
 * (cálculo, busca em documentos e notas, nota nova, rotina, análise de impacto, pedido de ação no PC).
 * O roteador escolhe as skills pelo texto do usuário e pode combinar várias. Quem age fora do Maximus
 * (pc_*) só devolve uma PROPOSTA com `requerAprovacao`: executar é decisão do dono, no painel do computador.
 * Skills que dependem de um programa que ainda não está ligado dizem isso (`disponivel: false` + causa), sem simular resultado.
 */
import { resolverMatematica } from "./matematica";
import { calcularAvancado } from "./matematicaAvancada";
import { buscarTrechos, type Doc } from "./docs";
import { buscarHibrido, criar as criarNota, type Nota } from "./notasCerebro";
import { criar as criarRotina, type Armazem } from "./rotinas";
import { impacto, testesAfetados, type Grafo as Projeto } from "./analiseCodigo";

export type Contexto = { notas: Nota[]; docs: Doc[]; ls?: Armazem; projeto?: Projeto; motorAtivo?: boolean };
export type Saida = { ok: boolean; texto: string; dados?: unknown; requerAprovacao?: { tipo: string; detalhe: Record<string, string> }; notasNovas?: Nota[] };
export type Skill = {
  id: string;
  nome: string;
  agente: string;
  descricao: string;
  gatilhos: RegExp[];
  parametros: { nome: string; obrigatorio: boolean; descricao: string }[];
  disponivel: (c: Contexto) => { ok: boolean; causa?: string };
  extrair: (texto: string) => Record<string, string>;
  executar: (p: Record<string, string>, c: Contexto) => Promise<Saida> | Saida;
};

const tudoOk = () => ({ ok: true });
const depoisDe = (texto: string, re: RegExp) => re.exec(texto)?.[1]?.trim().replace(/^["“”']|["“”']$/g, "") ?? "";

export const SKILLS: Skill[] = [
  {
    id: "calcular", nome: "Calcular", agente: "max", descricao: "Resolve contas, porcentagens, juros, unidades e equações com exatidão, sem modelo de linguagem.",
    gatilhos: [/\b(calcul[ae]|quanto\s+(?:é|e|fica|vale)|resolv[ae]|equa[cç][aã]o|porcentagem|juros)(?![\p{L}])/iu, /\d\s*[-+*/x×^÷]\s*\d/],
    parametros: [{ nome: "expressao", obrigatorio: true, descricao: "a conta ou o problema" }],
    disponivel: tudoOk, extrair: (t) => ({ expressao: t }),
    executar: (p) => {
      const r = resolverMatematica(p.expressao);
      return r ? { ok: true, texto: r, dados: r } : { ok: false, texto: "Não consegui resolver essa conta com exatidão; mande-a com os números e a operação." };
    },
  },
  {
    id: "calcular_avancado", nome: "Calcular (unidades, matrizes, trigonometria)", agente: "max", descricao: "Math.js: converte unidades, faz matrizes (determinante, inversa), trigonometria, números complexos e estatística, com exatidão.",
    gatilhos: [/\b(converta|converter)\s.+\b(para|em|pra)\s/iu, /\b(determinante|inversa|transposta)(?![\p{L}])/iu, /\b(sin|cos|tan|sqrt|mean|median|std|det|inv|transpose)\s*\(/i, /\[[^\]]*[;,][^\]]*\]/],
    parametros: [{ nome: "expressao", obrigatorio: true, descricao: "a expressão com unidades, matriz ou função" }],
    disponivel: tudoOk, extrair: (t) => ({ expressao: t }),
    executar: async (p) => {
      const r = await calcularAvancado(p.expressao);
      return r.ok ? { ok: true, texto: `${r.expressao} = **${r.resultado}**`, dados: r.resultado } : { ok: false, texto: `Não consegui calcular: ${r.motivo}.` };
    },
  },
  {
    id: "buscar_documentos", nome: "Buscar nos documentos", agente: "logos", descricao: "Procura trechos nos documentos da Biblioteca Império e cita página ou capítulo.",
    gatilhos: [/\b(nos? (meus )?(documentos|livros|pdfs?)|na biblioteca|o que (o|a) .{0,30} diz sobre)\b/i],
    parametros: [{ nome: "consulta", obrigatorio: true, descricao: "o que procurar" }],
    disponivel: (c) => (c.docs.length ? { ok: true } : { ok: false, causa: "Nenhum documento importado na Biblioteca." }),
    extrair: (t) => ({ consulta: depoisDe(t, /\b(?:sobre|por)\s+(?!os\b|meus\b)(.{3,120})$/i) || t.replace(/\b(procur[ae]|busque?|nos?|meus?|documentos|livros|pdfs?|na biblioteca)\b/gi, " ").trim() }),
    executar: (p, c) => {
      const r = buscarTrechos(c.docs, p.consulta, 5);
      return r.length ? { ok: true, texto: r.map((x) => `- ${x.doc}${x.ref ? ` (${x.ref})` : ""}: ${x.texto.slice(0, 200)}`).join("\n"), dados: r } : { ok: false, texto: "Nada encontrado nos documentos para essa busca." };
    },
  },
  {
    id: "buscar_cerebro", nome: "Buscar no cérebro", agente: "legacy", descricao: "Busca híbrida nas notas conectadas e nos documentos, explicando por que cada item apareceu.",
    gatilhos: [/\b(minhas notas|no meu c[eé]rebro|o que (eu )?anotei|lembra (de|do|da) )\b/i],
    parametros: [{ nome: "consulta", obrigatorio: true, descricao: "o que procurar" }],
    disponivel: (c) => (c.notas.length || c.docs.length ? { ok: true } : { ok: false, causa: "Cérebro vazio: crie notas ou importe documentos." }),
    extrair: (t) => ({ consulta: depoisDe(t, /(?:sobre|de|do|da)\s+(.{3,100})$/i) || t }),
    executar: (p, c) => {
      const r = buscarHibrido(c.notas, c.docs, p.consulta, 5);
      return r.length ? { ok: true, texto: r.map((x) => `- ${x.titulo} (${x.motivos.join(", ")}): ${x.trecho}`).join("\n"), dados: r } : { ok: false, texto: "Nada encontrado nas notas nem nos documentos." };
    },
  },
  {
    id: "criar_nota", nome: "Criar nota", agente: "legacy", descricao: "Cria uma nota no cérebro conectado (aceita [[links]] e #tags no texto).",
    gatilhos: [/\b(anote|anota|crie uma nota|salve (isso )?como nota|guarde (isso )?nas notas)\b/i],
    parametros: [{ nome: "titulo", obrigatorio: true, descricao: "título da nota" }, { nome: "corpo", obrigatorio: false, descricao: "conteúdo" }],
    disponivel: tudoOk,
    extrair: (t) => {
      const corpo = depoisDe(t, /(?:anote|anota|nota)[:\s]+(.{3,4000})$/is) || t;
      return { titulo: corpo.split(/[.\n:]/)[0].slice(0, 60), corpo };
    },
    executar: (p, c) => {
      const r = criarNota(c.notas, p.titulo, p.corpo ?? "");
      return r.erro ? { ok: false, texto: r.erro } : { ok: true, texto: `Nota "${r.nota!.titulo}" criada.`, notasNovas: r.notas };
    },
  },
  {
    id: "criar_rotina", nome: "Criar rotina", agente: "concordia", descricao: "Agenda uma rotina local (relatório do dia ou lembrete) em um horário, rodando só com o app aberto.",
    gatilhos: [/\b(toda manh[aã]|todo dia|todos os dias|me lembre|crie uma rotina|rotina di[aá]ria)\b/i],
    parametros: [{ nome: "hora", obrigatorio: true, descricao: "HH:MM" }, { nome: "texto", obrigatorio: false, descricao: "o lembrete" }],
    disponivel: (c) => (c.ls ? { ok: true } : { ok: false, causa: "Sem armazenamento local disponível." }),
    extrair: (t) => {
      const m = /(\d{1,2})\s*(?:h|:)\s*(\d{2})?/i.exec(t);
      const hora = m ? `${m[1].padStart(2, "0")}:${m[2] ?? "00"}` : "";
      return { hora, texto: depoisDe(t, /lembre(?:-me)?(?: de)?\s+(.{3,160})$/i), tipo: /relat[oó]rio/i.test(t) ? "relatorio_dia" : "lembrete" };
    },
    executar: (p, c) => {
      if (!/^\d{2}:\d{2}$/.test(p.hora)) return { ok: false, texto: "Diga o horário da rotina, por exemplo 7h30." };
      const tipo = p.tipo === "relatorio_dia" ? "relatorio_dia" : "lembrete";
      if (tipo === "lembrete" && !p.texto) return { ok: false, texto: "Diga o que devo lembrar." };
      const r = criarRotina(c.ls!, { nome: tipo === "relatorio_dia" ? "Relatório do dia" : "Lembrete", agente: "concordia", tipo, texto: p.texto, hora: p.hora });
      return typeof r === "string" ? { ok: false, texto: r } : { ok: true, texto: `Rotina criada para ${p.hora}.` };
    },
  },
  {
    id: "impacto_codigo", nome: "Impacto de mudança no código", agente: "maestro", descricao: "Mostra o que depende de um arquivo e quais testes rodar, a partir da pasta do projeto já analisada.",
    gatilhos: [/\b(o que (quebra|depende)|impacto (de|da) (mudar|alterar)|se eu (mudar|alterar))\b/i],
    parametros: [{ nome: "arquivo", obrigatorio: true, descricao: "caminho do arquivo" }],
    disponivel: (c) => (c.projeto ? { ok: true } : { ok: false, causa: "Escolha a pasta do projeto no card de análise do repositório (Conexões)." }),
    extrair: (t) => ({ arquivo: /([\w./-]+\.(?:ts|tsx|js|jsx|py|mjs))/i.exec(t)?.[1] ?? "" }),
    executar: (p, c) => {
      if (!p.arquivo) return { ok: false, texto: "Diga o arquivo, por exemplo src/lib/x.ts." };
      const r = impacto(c.projeto!, p.arquivo);
      const t = testesAfetados(c.projeto!, p.arquivo);
      return { ok: true, texto: `${r.length} arquivo(s) dependem de ${p.arquivo}; testes afetados: ${t.join(", ") || "nenhum"}.`, dados: r };
    },
  },
  {
    id: "pc_listar", nome: "Listar pasta no PC", agente: "maestro", descricao: "Propõe listar uma pasta do computador; a leitura só acontece dentro do escopo configurado no motor e com o painel do PC.",
    gatilhos: [/\b(liste|listar|mostre) (os )?(arquivos|a pasta)\b/i, /\borganize (meus )?arquivos\b/i],
    parametros: [{ nome: "caminho", obrigatorio: true, descricao: "pasta" }],
    disponivel: (c) => (c.motorAtivo ? { ok: true } : { ok: false, causa: "Motor local desligado ou não pareado (Conexões > Motor local)." }),
    extrair: (t) => ({ caminho: /([A-Za-z]:\\[^\s"']+|~?\/[^\s"']+)/.exec(t)?.[1] ?? "" }),
    executar: (p) => (p.caminho ? { ok: true, texto: `Proposta: listar ${p.caminho}. Abra o painel do computador para aprovar.`, requerAprovacao: { tipo: "pc.listar", detalhe: { caminho: p.caminho } } } : { ok: false, texto: "Diga a pasta." }),
  },
  {
    id: "gerar_imagem", nome: "Gerar imagem", agente: "brasao", descricao: "Gera imagens a partir de uma descrição usando um gerador local (ComfyUI ou InvokeAI) ligado pelo motor.",
    gatilhos: [/\b(gere|crie|fa[cç]a|desenhe) (uma |um )?(imagem|foto|ilustra[cç][aã]o|logo|arte)\b/i],
    parametros: [{ nome: "descricao", obrigatorio: true, descricao: "o que desenhar" }],
    disponivel: () => ({ ok: false, causa: "Nenhum gerador de imagem local está ligado ao motor (ComfyUI/InvokeAI exigem instalação e GPU no PC)." }),
    extrair: (t) => ({ descricao: t }),
    executar: () => ({ ok: false, texto: "Geração de imagem indisponível: nenhum gerador local ligado." }),
  },
];

export type Escolha = { skill: Skill; pontos: number; parametros: Record<string, string> };

/** Escolhe as skills pelo texto: pontua gatilhos e devolve em ordem; só as que passam do mínimo entram. */
export function rotear(texto: string, max = 3): Escolha[] {
  const t = texto.slice(0, 4000);
  return SKILLS.map((skill) => ({ skill, pontos: skill.gatilhos.reduce((s, g) => s + (g.test(t) ? 1 : 0), 0), parametros: skill.extrair(t) }))
    .filter((e) => e.pontos > 0)
    .sort((a, b) => b.pontos - a.pontos)
    .slice(0, max);
}

export type Passo = { skill: string; ok: boolean; texto: string; indisponivel?: string; requerAprovacao?: Saida["requerAprovacao"] };
/** Executa as skills escolhidas, em sequência, e devolve o resultado de cada uma. Falha de um passo não apaga os outros. */
export async function executarPlano(texto: string, c: Contexto, max = 3): Promise<{ passos: Passo[]; notas: Nota[] }> {
  const passos: Passo[] = [];
  let ctx = c;
  for (const e of rotear(texto, max)) {
    const d = e.skill.disponivel(ctx);
    if (!d.ok) { passos.push({ skill: e.skill.id, ok: false, texto: d.causa ?? "indisponível", indisponivel: d.causa }); continue; }
    try {
      const s = await e.skill.executar(e.parametros, ctx);
      passos.push({ skill: e.skill.id, ok: s.ok, texto: s.texto, ...(s.requerAprovacao ? { requerAprovacao: s.requerAprovacao } : {}) });
      if (s.notasNovas) ctx = { ...ctx, notas: s.notasNovas };
    } catch (err) {
      passos.push({ skill: e.skill.id, ok: false, texto: `Falhou: ${err instanceof Error ? err.message.slice(0, 120) : "erro"}` });
    }
  }
  return { passos, notas: ctx.notas };
}
