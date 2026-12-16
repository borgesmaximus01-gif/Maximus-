import { describe, expect, it } from "vitest";
import { AGENTS } from "@/lib/agents";
import { analisar } from "@/lib/nucleo/intencao";
import { GATILHOS, delegar, mensagemDaTarefa, promptDoAgente, consolidarLocal } from "@/lib/nucleo/coordenacao";
import type { Run, Tarefa } from "@/lib/nucleo/tipos";

describe("intenção e contexto", () => {
  it("separa objetivos de um pedido composto e acha prazo, orçamento e proibição", () => {
    const a = analisar("Pesquise o que Marco Aurélio diz sobre disciplina com fontes; depois monte um plano de estudo de 4 semanas, sem gastar nada, até 20/12. Não publique nada.");
    expect(a.objetivos.length).toBeGreaterThanOrEqual(2);
    expect(a.restricoes.map((r) => r.tipo)).toEqual(expect.arrayContaining(["prazo", "orcamento", "proibicao"]));
    expect(a.precisaFontes).toBe(true);
    expect(a.ferramentas).toContain("biblioteca.buscar");
    expect(a.multiEtapas).toBe(true);
    expect(a.complexidade).toBeGreaterThan(0.4);
  });
  it("conversa curta é simples; pedido grande é complexo; a complexidade fica em 0..1", () => {
    const simples = analisar("oi, tudo bem?");
    const grande = analisar("Compare três arquiteturas de microsserviços, analise os trade-offs de custo e latência, escreva o código de exemplo em TypeScript e depois proponha um plano de migração por etapas.");
    expect(simples.intencao).toBe("conversa");
    expect(simples.precisaPlano).toBe(false);
    expect(simples.complexidade).toBeLessThan(0.3);
    expect(grande.complexidade).toBeGreaterThan(simples.complexidade + 0.3);
    for (const a of [simples, grande]) expect(a.complexidade >= 0 && a.complexidade <= 1).toBe(true);
  });
  it("marca como sensível o que é irreversível, caro ou com terceiros", () => {
    expect(analisar("Envie um e-mail para o João cancelando o contrato").sensivel.length).toBeGreaterThan(0);
    expect(analisar("Apague todos os arquivos da pasta de backup").intencao).toBe("acao_sensivel");
    expect(analisar("Compre as passagens para sexta").sensivel).toContain("gastar dinheiro ou assumir compromisso");
    expect(analisar("Explique o que é estoicismo").sensivel).toEqual([]);
  });
  it("detecta URL, conta e arquivo e sugere a ferramenta certa", () => {
    expect(analisar("Resuma https://pt.wikipedia.org/wiki/Estoicismo").ferramentas).toContain("web.ler");
    expect(analisar("Quanto é 1250*12/365? calcule").ferramentas).toContain("calculo.avaliar");
    expect(analisar("Leia o arquivo notas/plano.md e resuma").ferramentas).toContain("arquivos.ler");
  });
});

describe("coordenação: delegação por especialidade", () => {
  const amostras: Record<string, string> = {
    invictus: "Tenho um dilema estratégico: qual a melhor decisão entre duas opções, com prós e contras e pré-mortem?",
    prime: "Monte o plano de ação do projeto com cronograma, responsáveis e marcos de entrega",
    honor: "Faça a auditoria e a revisão de qualidade deste trabalho e dê o veredito",
    sentinela: "Como proteger minha privacidade e senhas contra phishing e vazamento de dados?",
    logos: "Resuma e organize minhas notas num mapa de conceitos com glossário",
    yasaf: "Qual a evidência científica? Faça uma revisão sistemática da literatura científica sobre o tema",
    knight: "Verifique se isso é verdade: checar fato sobre um boato que recebi",
    sirius: "Quais tendências de tecnologia e inovação em startups devo acompanhar?",
    maestro: "Escreva uma função em TypeScript que corrija esse bug no endpoint da API",
    vulcanus: "Projete um fluxo multiagente com prompts e avaliação para um agente de IA com RAG",
    tita: "Desenhe a infraestrutura em nuvem com Docker e banco de dados escalável para reduzir a latência",
    aurelio: "Monte meu plano de estudos com currículo e trilha de aprendizagem para aprender do zero",
    constantino: "Me ensine e explique como funciona a fotossíntese, com uma analogia",
    legacy: "Crie flashcards e anotações de revisão espaçada do capítulo",
    virtus: "Me ajude a organizar minha vida e as tarefas do dia a dia, resolver um problema pessoal",
    concordia: "Monte minha agenda e rotina semanal com bloco de foco e horários",
    elo: "Redija um e-mail com o tom certo para responder ao cliente",
    rocky: "Monte um treino de hipertrofia na academia com supino e agachamento",
    magno: "Analise o fluxo de caixa, a margem e o lucro da minha empresa",
    apogeu: "Defina o posicionamento, a proposta de valor e o preço frente aos concorrentes do nicho",
    royal: "Crie o calendário editorial de marketing e conteúdo para Instagram e YouTube com copy",
    courage: "Monte o funil de vendas e o script de follow-up para tratar objeções e fechar",
    spartacus: "Faça a prospecção de leads e defina o cliente ideal para a abordagem outbound",
    colosso: "Planeje o lançamento do meu e-book e curso online como produto digital",
    brasao: "Defina a identidade visual, logo, paleta e tipografia da marca",
    solis: "Escreva o storyboard e a narração do vídeo e o prompt de imagem da capa",
  };
  it("todo agente cadastrado (menos o Núcleo) tem gatilho e é alcançável por um pedido do assunto dele", () => {
    const ids = Object.keys(AGENTS).filter((id) => id !== "max");
    for (const id of ids) {
      expect(GATILHOS[id], `gatilho de ${id}`).toBeInstanceOf(RegExp);
      expect(amostras[id], `amostra de ${id}`).toBeTruthy();
      const d = delegar(amostras[id]);
      expect([d.lider, ...d.apoio], `${id} deveria ser acionado por: ${amostras[id]} (ranking ${JSON.stringify(d.ranking.slice(0, 3))})`).toContain(id);
    }
  });
  it("sem especialista claro, o Max atende; pedido de duas áreas chama líder e apoio", () => {
    expect(delegar("oi").lider).toBe("max");
    const d = delegar("Crie o funil de vendas, o script de follow-up e o calendário de marketing para Instagram");
    expect(d.apoio.length).toBeGreaterThanOrEqual(1);
    expect(new Set([d.lider, ...d.apoio]).size).toBe(1 + d.apoio.length);
  });
  it("cada agente recebe só as saídas das tarefas de que depende", () => {
    const t = (id: string, extra: Partial<Tarefa>): Tarefa => ({ id, titulo: id, tipo: "agente", depende: [], status: "concluida", tentativas: 1, ...extra }) as Tarefa;
    const tarefas = [t("a", { resultado: "SEGREDO-DO-A" }), t("b", { resultado: "SAIDA-DO-B" }), t("c", { depende: ["b"], status: "pendente", agente: "maestro" })];
    const run = { pedido: "faça tudo", analise: analisar("faça tudo"), tarefas } as unknown as Run;
    const msg = mensagemDaTarefa({ run, tarefa: tarefas[2] });
    expect(msg).toContain("SAIDA-DO-B");
    expect(msg).not.toContain("SEGREDO-DO-A");
    expect(promptDoAgente("maestro")).toContain("Maestro");
    expect(promptDoAgente("maestro")).toMatch(/DADO NÃO CONFIÁVEL/);
  });
  it("consolida entregas, lista fontes e diz com franqueza o que falhou", () => {
    const t = (id: string, o: Partial<Tarefa>): Tarefa => ({ id, titulo: id, tipo: "agente", depende: [], status: "concluida", tentativas: 1, ...o }) as Tarefa;
    const txt = consolidarLocal({ tarefas: [t("x", { resultado: "Resultado X", agente: "rocky" }), t("y", { status: "falhou", erro: "rede caiu" }), t("z", { status: "ignorada" })], fontes: [{ n: 1, id: "1", titulo: "Meditações", origem: "biblioteca", autor: "Marco Aurélio", trecho: "t", score: 1 }] });
    expect(txt).toContain("Resultado X");
    expect(txt).toContain("[1] Meditações — Marco Aurélio");
    expect(txt).toContain("rede caiu");
    expect(txt).toContain("não rodou porque uma etapa de que dependia falhou");
  });
});
