"use client";

/**
 * O que está medido, o que é palpite e o que está bloqueado, em palavras simples. Escrito à mão e conferido contra o
 * relatório (relatorios/RELATORIO-NUCLEO.md); nada aqui é calculado, para não parecer medição.
 */
const LINHAS: { estado: "medido" | "palpite" | "bloqueado" | "parcial"; texto: string }[] = [
  { estado: "medido", texto: "Testes automáticos de código (unidade, rota, E2E de navegador, acessibilidade) rodam e passam — com respostas de provedor simuladas onde está escrito “simulado”." },
  { estado: "medido", texto: "Motor local: protocolo, token, DSPy 3.5 e OpenJarvis 1.0.4 (Apache-2.0) importam e rodam no teste Python." },
  { estado: "palpite", texto: "Qualidade e velocidade dos modelos no catálogo: são estimativas iniciais. Só viram medida depois de “Testar os modelos” ou de conversas reais." },
  { estado: "palpite", texto: "Os ~3,5 trilhões de parâmetros somam um ecossistema de vários modelos; não são uma rede única." },
  { estado: "parcial", texto: "Os 53 agentes existem com ficha, permissões e memória isolada. Existe o harness de qualificação (31.800 avaliações, 199/200 por rodada, zero falhas críticas, gabarito protegido), validado com respondedores de teste; nenhum agente foi qualificado, porque isso exige inferência real (npm run qualificar:real)." },
  { estado: "parcial", texto: "Acesso privado no servidor (MAXIMUS_ACESSO=privado, sessão por cookie, falha fechada) foi testado em servidor real; está desligado por padrão e ainda não está ativado em produção. Cloudflare Access não foi configurado." },
  { estado: "parcial", texto: "Cowork: salas privadas locais com tarefas, decisões e importação de conversas. Agentes ainda não respondem dentro da sala (depende de inferência real)." },
  { estado: "bloqueado", texto: "Inferência real de ponta a ponta: exige uma chave de provedor gratuito ou Ollama/LM Studio no seu computador (o ambiente de desenvolvimento não alcança esses provedores). Rode o motor local e “npm run validar:real”." },
  { estado: "bloqueado", texto: "Composio: nenhum conector disponível nesta sessão. Google Calendar: autorização não concluída. Gmail: só leitura de rótulos foi usada; nada foi enviado." },
  { estado: "bloqueado", texto: "Produção: só há prévias de implantação; não há login/Cloudflare Access validado. Código no GitHub não prova produção." },
];

export default function StatusHonesto() {
  return (
    <article className="cartao-conexao">
      <header>
        <h3>Estado real do sistema</h3>
      </header>
      <ul>
        {LINHAS.map((l) => (
          <li key={l.texto}><strong>{l.estado}</strong>: {l.texto}</li>
        ))}
      </ul>
    </article>
  );
}
