/** Lista das ferramentas para a tela (sem importar o código do servidor). Um teste garante que bate com ferramentas.ts. */
export const FERRAMENTAS_META: { nome: string; descricao: string }[] = [
  { nome: "calcular", descricao: "Conta exata, sem eval" },
  { nome: "data_hora", descricao: "Data e hora atuais" },
  { nome: "buscar_web", descricao: "Busca na Wikipédia" },
  { nome: "ler_pagina", descricao: "Lê o texto de uma página pública, com proteção contra rede interna" },
  { nome: "npm_pacote", descricao: "Versão, licença e dependências de um pacote do npm" },
  { nome: "github_listar", descricao: "Lista arquivos de um repositório público" },
  { nome: "github_ler", descricao: "Lê um arquivo de um repositório público" },
  { nome: "analisar_codigo", descricao: "Símbolos, chamadores, impacto de mudança e ciclos em TS/JS/Python" },
  { nome: "converter_markdown", descricao: "HTML, CSV, JSON e texto para Markdown" },
];
