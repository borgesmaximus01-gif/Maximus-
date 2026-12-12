import type { ModeId } from "./security";

/**
 * Pergunta do passo. `escolha` (padrão): 3 opções. `vf`: verdadeiro ou falso (opções "Verdadeiro" e "Falso"; `certa` 0 ou 1).
 * `completar`: o texto traz "_____" e a pessoa digita a palavra; vale `resposta` ou qualquer item de `aceitas`.
 */
export type Pergunta = { texto: string; opcoes: string[]; certa: number; porque: string; tipo?: "escolha" | "vf" | "completar"; resposta?: string; aceitas?: string[]; dica?: string };
export type Passo = {
  titulo: string;
  fala: string;
  quadro: string[];
  pergunta: Pergunta;
  /** exemplo concreto do dia a dia, escrito no fim do quadro */
  exemplo?: string;
  /** etapas de um processo, desenhadas como caixas com setas no quadro 3D */
  esquema?: string[];
};
export type Curso = {
  id: string;
  titulo: string;
  resumo: string;
  modo: ModeId;
  /** quem ensina (id do agente) */
  professor: string;
  minutos: number;
  tags: string[];
  /** ids de fontes da Biblioteca */
  fontes: string[];
  passos: Passo[];
  /** o que levar da aula, em poucas linhas (mostrado no fim) */
  revisao?: string[];
};

/**
 * Cursos curtos e conservadores. Cada passo tem: o que o professor diz, o que vai ao quadro e uma pergunta
 * com explicação. São introduções, não substituem acompanhamento profissional.
 */
export const CURSOS: Curso[] = [
  {
    id: "memoria",
    titulo: "Estudar para lembrar",
    resumo: "Por que esquecemos e o que fazer: testar-se, espaçar e intercalar.",
    modo: "estudos",
    professor: "constantino",
    minutos: 12,
    tags: ["estudo", "estudar", "memoria", "aprender", "prova", "revisao", "concurso", "faculdade"],
    fontes: ["ebbinghaus", "make-it-stick", "mind-for-numbers"],
    passos: [
      {
        titulo: "Esquecer é o normal",
        fala: "Antes de qualquer técnica, uma notícia boa: esquecer não é falha sua, é o comportamento padrão da memória.",
        quadro: ["Ebbinghaus (1885) mediu o esquecimento com listas de sílabas.", "O esquecimento é mais rápido logo depois de aprender e depois desacelera.", "Revisar no momento certo reinicia e fortalece a lembrança."],
        pergunta: { texto: "Segundo a curva do esquecimento, quando perdemos mais informação?", opcoes: ["Logo depois de aprender", "Só depois de um mês", "Apenas enquanto dormimos"], certa: 0, porque: "A queda é mais acentuada no começo e depois desacelera. Por isso a primeira revisão deve vir cedo." },
      },
      {
        titulo: "Recuperar vale mais que reler",
        fala: "Reler dá a sensação de que você sabe. Tentar lembrar é o que de fato constrói a memória.",
        quadro: ["Recuperação ativa: feche o material e escreva o que lembra.", "Depois confira o que faltou e corrija.", "Reler e grifar passam familiaridade, mas fixam menos."],
        pergunta: { texto: "Qual estratégia costuma fixar melhor o conteúdo?", opcoes: ["Reler o capítulo três vezes", "Fechar o material e tentar lembrar", "Grifar tudo com marca-texto"], certa: 1, porque: "Esforçar-se para recuperar a informação fortalece o caminho até ela. É o efeito do teste." },
      },
      {
        titulo: "Espaçar as revisões",
        fala: "Estudar tudo na véspera funciona para amanhã, e some na semana seguinte. Espaçar é o truque.",
        quadro: ["Sugestão de intervalos: 1, 3, 7, 14 e 30 dias.", "Cada revisão pode ser curta: 5 a 10 minutos.", "Use o instrumento de Revisão do Laboratório para marcar as datas."],
        pergunta: { texto: "Você estudou na segunda. Qual plano segue melhor o espaçamento?", opcoes: ["Rever tudo só na véspera da prova", "Rever na terça, na quinta e na semana seguinte", "Não rever: já estudei"], certa: 1, porque: "Revisões em intervalos crescentes combatem o esquecimento com pouco tempo total." },
      },
      {
        titulo: "Intercalar os assuntos",
        fala: "Treinar um tipo de problema por vez parece eficiente. Misturar é mais difícil, e ensina a escolher o método.",
        quadro: ["Em vez de A A A B B B C C C, faça A B C A B C.", "Você aprende a reconhecer qual técnica usar, não só a executá-la.", "Parece pior na hora e rende mais no longo prazo."],
        pergunta: { texto: "Intercalar significa…", opcoes: ["Estudar um assunto até esgotar", "Alternar entre tipos de problema na mesma sessão", "Estudar só de madrugada"], certa: 1, porque: "Alternar obriga o cérebro a identificar o problema antes de resolver, e isso é o que a prova cobra." },
      },
      {
        titulo: "A dificuldade que ajuda",
        fala: "Fechando: se está um pouco difícil lembrar, provavelmente é um bom sinal. Vamos montar seu plano.",
        quadro: ["Dificuldade desejável: esforço moderado melhora a retenção.", "Plano mínimo: 25 minutos de prática com teste + revisões espaçadas.", "Se errou muito, volte ao material e tente de novo em outro dia."],
        pergunta: { texto: "Durante a prática, sentir que é difícil lembrar costuma ser…", opcoes: ["Sinal de que você não serve para isso", "Normal, e muitas vezes sinal de aprendizado útil", "Motivo para parar de testar-se"], certa: 1, porque: "O esforço moderado de recuperação é justamente o que reforça a memória. Pare de se testar só se estiver exausto." },
      },
    ],
  },
  {
    id: "sono",
    titulo: "Dormir bem: o essencial",
    resumo: "Quanto dormir, luz, cafeína e o que fazer quando o sono não vem.",
    modo: "sono",
    professor: "constantino",
    minutos: 10,
    tags: ["sono", "dormir", "insonia", "cansaco", "energia", "cafeina", "descanso"],
    fontes: ["sono-7h", "tcc-i"],
    passos: [
      {
        titulo: "Quanto dormir",
        fala: "Primeiro o número: ele existe, e é menos do que muita gente imagina precisar abrir mão.",
        quadro: ["Consenso de duas sociedades de sono (2015): adultos, 7 horas ou mais por noite.", "A necessidade varia entre pessoas.", "Dormir menos de 7 horas de forma regular se associa a piores desfechos de saúde."],
        pergunta: { texto: "Qual é a recomendação de consenso para adultos?", opcoes: ["5 horas bastam", "7 horas ou mais", "Exatamente 10 horas"], certa: 1, porque: "O consenso é de 7 horas ou mais, regularmente. Menos que isso, de forma crônica, cobra um preço." },
      },
      {
        titulo: "Regularidade manda",
        fala: "Horário fixo para acordar é o ajuste mais barato e mais poderoso que existe.",
        quadro: ["Fixe o horário de acordar, inclusive nos fins de semana.", "Conte 7,5 a 8 horas para trás para achar a hora de deitar.", "Ciclos de ~90 min são uma média: use o Laboratório como guia, não como lei."],
        pergunta: { texto: "Por que o horário fixo de acordar ajuda?", opcoes: ["Ancora o relógio biológico", "Elimina a necessidade de dormir", "Só serve para quem trabalha cedo"], certa: 0, porque: "O corpo funciona em ritmo de ~24 h. Um âncora estável de despertar organiza sono, fome e energia." },
      },
      {
        titulo: "Luz e relógio",
        fala: "A luz é o principal botão de ajuste do seu relógio interno.",
        quadro: ["Luz natural de manhã ajuda a marcar o início do dia.", "À noite, reduza luz forte e telas brilhantes na última hora.", "Quarto escuro, fresco e silencioso."],
        pergunta: { texto: "Qual hábito apoia um sono melhor?", opcoes: ["Luz forte e tela até a hora de deitar", "Luz natural de manhã e menos luz forte à noite", "Dormir de dia para compensar"], certa: 1, porque: "Luz pela manhã e penumbra à noite reforçam o sinal de dia e noite para o cérebro." },
      },
      {
        titulo: "Cafeína tem prazo",
        fala: "O café da tarde ainda está no seu corpo quando você deita.",
        quadro: ["A cafeína leva horas para sair do corpo (em média cerca de 5 a 6 horas, varia muito).", "Se o sono está ruim, teste cortar cafeína depois do almoço.", "Álcool ajuda a adormecer, mas piora a qualidade do sono."],
        pergunta: { texto: "Um café às 17h pode atrapalhar porque…", opcoes: ["Cafeína some em minutos", "Parte ainda estará ativa à noite", "Só atrapalha quem toma açúcar"], certa: 1, porque: "A cafeína tem meia-vida de horas, então uma parte significativa ainda circula na hora de dormir." },
      },
      {
        titulo: "Quando o sono não vem",
        fala: "Insônia é comum e tem tratamento. A primeira linha não é remédio.",
        quadro: ["A TCC para insônia é recomendada como primeiro tratamento (ACP, 2016).", "Controle de estímulos: cama é para dormir; se não pegar no sono em ~20 min, levante e volte com sono.", "Insônia que persiste por semanas: procure um médico."],
        pergunta: { texto: "Você está há 30 minutos rolando na cama. O que fazer?", opcoes: ["Ficar mais tempo na cama tentando", "Levantar, fazer algo calmo com pouca luz e voltar com sono", "Mexer no celular até cansar"], certa: 1, porque: "Associar a cama a ficar acordado reforça a insônia. Sair e voltar com sono recondiciona o cérebro." },
      },
    ],
  },
  {
    id: "forca",
    titulo: "Treino de força: fundamentos",
    resumo: "Progressão, volume, esforço e recuperação, sem complicar.",
    modo: "treino",
    professor: "rocky",
    minutos: 12,
    tags: ["treino", "musculacao", "hipertrofia", "forca", "academia", "exercicio", "musculo"],
    fontes: ["acsm-progressao", "schoenfeld-volume", "rir-rpe", "issn-proteina", "oms-atividade"],
    passos: [
      {
        titulo: "Sobrecarga progressiva",
        fala: "O músculo só se adapta se for desafiado um pouco além do que já faz. Isso se chama progressão.",
        quadro: ["Aumente carga, repetições ou séries aos poucos.", "Quando fechar todas as séries no topo da faixa de repetições, suba a carga em um degrau pequeno.", "Anote os treinos: o caderno é a ferramenta."],
        pergunta: { texto: "Você fez 3 séries de 12 com boa técnica e ficou fácil. O que fazer?", opcoes: ["Repetir igual para sempre", "Subir a carga um pouco no próximo treino", "Dobrar a carga de uma vez"], certa: 1, porque: "Progressão gradual é o princípio central. Saltos grandes aumentam o risco de lesão." },
      },
      {
        titulo: "Volume semanal",
        fala: "Quanto treinar? Existe uma faixa com boa evidência, e mais nem sempre é melhor.",
        quadro: ["Meta-análise (2017): cerca de 10 séries ou mais por semana por grupo muscular se associaram a mais ganho que menos de 5.", "Há retorno decrescente.", "Comece em torno de 10 e só suba se recuperar bem."],
        pergunta: { texto: "Um ponto de partida razoável de volume por grupo muscular é…", opcoes: ["1 série por semana", "Cerca de 10 séries por semana", "50 séries por semana"], certa: 1, porque: "Cerca de 10 séries semanais é um ponto de partida comum. O volume útil é limitado pela recuperação." },
      },
      {
        titulo: "Quão perto da falha",
        fala: "Você não precisa ir ao limite em toda série. Aprenda a medir o esforço.",
        quadro: ["RIR = repetições em reserva. RIR 2 significa que sobrariam 2.", "A maior parte do trabalho útil fica entre RIR 1 e 3.", "A percepção melhora com a prática."],
        pergunta: { texto: "Terminar uma série com RIR 2 quer dizer…", opcoes: ["Você falhou", "Você parou com 2 repetições sobrando", "Você fez 2 repetições"], certa: 1, porque: "RIR 2 = duas repetições de reserva antes da falha. É um esforço forte, mas controlado." },
      },
      {
        titulo: "Técnica e segurança",
        fala: "Técnica primeiro, carga depois. E dor aguda não é motivo para insistir.",
        quadro: ["Domine o movimento com carga leve.", "Amplitude controlada, sem balançar o corpo.", "Dor aguda, articular ou que persiste: pare e procure avaliação profissional."],
        pergunta: { texto: "Surgiu uma dor aguda na articulação durante a série. O melhor é…", opcoes: ["Continuar, a dor passa", "Parar e, se persistir, procurar avaliação", "Aumentar a carga para compensar"], certa: 1, porque: "Dor aguda é um sinal de alerta. Insistir pode agravar uma lesão." },
      },
      {
        titulo: "Recuperação",
        fala: "O músculo cresce no descanso, não no treino. Fechamos com o que sustenta tudo isso.",
        quadro: ["Sono de 7 horas ou mais.", "Proteína: 1,4 a 2,0 g/kg/dia cobre a maioria de quem treina (posicionamento da ISSN).", "Dias de descanso e semanas mais leves de vez em quando."],
        pergunta: { texto: "Onde o músculo se recupera e cresce?", opcoes: ["Durante a série", "No descanso entre os treinos, com sono e alimentação", "Só no fim de semana"], certa: 1, porque: "O treino é o estímulo. A adaptação acontece na recuperação, por isso sono e proteína contam." },
      },
    ],
  },
  {
    id: "dinheiro",
    titulo: "Dinheiro: o básico que funciona",
    resumo: "Orçamento, reserva, juros compostos e dívida cara, sem promessa de ficar rico.",
    modo: "financas",
    professor: "magno",
    minutos: 12,
    tags: ["dinheiro", "financas", "orcamento", "investir", "divida", "juros", "poupar", "reserva"],
    fontes: ["all-your-worth", "reserva-emergencia", "psicologia-financeira", "homem-mais-rico"],
    passos: [
      {
        titulo: "Para onde vai o dinheiro",
        fala: "Sem enxergar o gasto, não há plano. O 50/30/20 é um mapa inicial, não uma lei.",
        quadro: ["Cerca de 50% necessidades, 30% desejos, 20% futuro (poupança e dívidas).", "Adapte à sua realidade: o importante é ter um padrão.", "Se as necessidades passam de 50%, ataque o maior custo fixo."],
        pergunta: { texto: "No 50/30/20, o que entra nos 20%?", opcoes: ["Lazer e restaurantes", "Poupança e quitação de dívidas", "Aluguel e mercado"], certa: 1, porque: "Os 20% são o futuro: reserva, investimentos e pagamento de dívidas." },
      },
      {
        titulo: "Reserva de emergência",
        fala: "A reserva existe para o imprevisto não virar dívida.",
        quadro: ["Meta comum: 3 a 6 meses do custo de vida essencial.", "Quem tem renda variável tende a mirar o topo da faixa.", "Prioridade é segurança e liquidez diária, não rendimento."],
        pergunta: { texto: "Qual é a prioridade ao escolher onde guardar a reserva?", opcoes: ["Maior retorno possível, com risco", "Segurança e liquidez", "Prazo longo e travado"], certa: 1, porque: "A reserva precisa estar disponível e segura quando o imprevisto chegar." },
      },
      {
        titulo: "Juros compostos",
        fala: "Juros compostos trabalham a seu favor ou contra você, dependendo de quem está devendo.",
        quadro: ["Os juros de cada mês incidem sobre o saldo já com os juros anteriores.", "Guardando todo mês, o tempo é o fator que mais pesa.", "Simule no Laboratório: meta, valor mensal e rendimento."],
        pergunta: { texto: "Em juros compostos, os juros do mês seguinte incidem sobre…", opcoes: ["Apenas o valor inicial", "O saldo já acrescido dos juros anteriores", "Somente o que você depositou no último mês"], certa: 1, porque: "Essa é a definição: juros sobre juros. Por isso o crescimento acelera com o tempo, e a dívida também." },
      },
      {
        titulo: "Dívida cara primeiro",
        fala: "Antes de pensar em investir, olhe a taxa da sua dívida.",
        quadro: ["Cartão rotativo e cheque especial têm juros entre os mais altos do mercado.", "Pagar uma dívida cara equivale a um retorno certo, de mesmo tamanho da taxa.", "Renegociar e trocar por dívida mais barata costuma valer a pena."],
        pergunta: { texto: "Você tem dívida de cartão rotativo e um dinheiro parado. O mais sensato é…", opcoes: ["Investir tudo e manter a dívida", "Priorizar quitar a dívida cara", "Ignorar até acabar o mês"], certa: 1, porque: "A taxa da dívida cara costuma ser maior do que qualquer retorno seguro que você consiga obter." },
      },
      {
        titulo: "Investir com cabeça",
        fala: "Último ponto: investir é sobre comportamento e prazo, não sobre achar o ativo mágico.",
        quadro: ["Diversifique e alinhe o risco ao prazo da meta.", "Desconfie de promessa de retorno alto e garantido.", "Este curso é educativo, não é recomendação de investimento."],
        pergunta: { texto: "Qual afirmação é honesta sobre investimentos?", opcoes: ["Retorno passado garante retorno futuro", "Retorno passado não garante retorno futuro", "Quem arrisca mais sempre ganha mais"], certa: 1, porque: "Rentabilidade passada não é garantia. Risco maior só aumenta a possibilidade de ganho e de perda." },
      },
    ],
  },
  {
    id: "pensar",
    titulo: "Pensar e decidir com método",
    resumo: "Vieses, pré-mortem, nível de evidência e prioridade.",
    modo: "planejador",
    professor: "invictus",
    minutos: 12,
    tags: ["decisao", "decidir", "planejar", "planejamento", "prioridade", "pensar", "estrategia", "produtividade"],
    fontes: ["rapido-devagar", "pre-mortem", "niveis-evidencia", "sete-habitos", "smart"],
    passos: [
      {
        titulo: "Seu cérebro tem atalhos",
        fala: "Decidir bem começa por saber onde o seu julgamento escorrega.",
        quadro: ["Viés de confirmação: procurar o que confirma o que já acredita.", "Ancoragem: o primeiro número que vê pesa demais.", "Aversão à perda: perder dói mais do que ganhar alegra."],
        pergunta: { texto: "Procurar só notícias que concordam com você é…", opcoes: ["Viés de confirmação", "Pensamento crítico", "Aversão à perda"], certa: 0, porque: "Buscar apenas o que confirma a crença é o viés de confirmação. O antídoto é procurar ativamente o contrário." },
      },
      {
        titulo: "Pré-mortem",
        fala: "Antes de começar, imagine que o projeto fracassou. Por quê?",
        quadro: ["Método de Gary Klein (2007).", "Assuma o fracasso como fato e liste as causas.", "Transforme as principais causas em salvaguardas."],
        pergunta: { texto: "Quando usar o pré-mortem?", opcoes: ["Depois que o projeto fracassou", "Antes de começar, imaginando o fracasso", "Nunca, só atrapalha"], certa: 1, porque: "Imaginar o fracasso antes libera críticas que o otimismo costuma esconder." },
      },
      {
        titulo: "Quanto confiar numa afirmação",
        fala: "Nem toda evidência pesa igual. Existe uma escada.",
        quadro: ["Topo: revisões sistemáticas e meta-análises.", "Depois: ensaios randomizados, coortes, caso-controle.", "Base: opinião, relato de caso, anedota. Veja a pirâmide na aba Pesquisa."],
        pergunta: { texto: "Qual tende a ser mais confiável?", opcoes: ["Um depoimento", "Uma meta-análise de vários ensaios", "A opinião de um famoso"], certa: 1, porque: "Reunir vários estudos bem feitos reduz o acaso e o viés de um estudo isolado." },
      },
      {
        titulo: "Importante não é urgente",
        fala: "A agenda se enche do urgente. O importante só entra se você reservar espaço.",
        quadro: ["Quadrantes: importante x urgente.", "Reserve blocos para o importante que não é urgente: saúde, estudo, relações.", "Use a aba Hoje para encaixar esses blocos na agenda."],
        pergunta: { texto: "Qual tarefa é importante e não urgente?", opcoes: ["Atender qualquer notificação", "Treinar e dormir bem", "Responder um e-mail de spam"], certa: 1, porque: "Saúde e estudo raramente são urgentes, e por isso são adiados, até virarem problema." },
      },
      {
        titulo: "Decisões grandes e pequenas",
        fala: "Última regra: dê a cada decisão o tempo que ela merece.",
        quadro: ["Decisão reversível: decida rápido e ajuste.", "Decisão irreversível: devagar, com o argumento contrário por escrito.", "Defina metas específicas, com número e prazo (SMART)."],
        pergunta: { texto: "Para uma decisão difícil de desfazer, o melhor é…", opcoes: ["Decidir no impulso", "Esperar e escrever o argumento contrário", "Deixar outro decidir sempre"], certa: 1, porque: "Quanto mais caro desfazer, mais vale desacelerar e testar o raciocínio." },
      },
    ],
  },
  {
    id: "habitos",
    titulo: "Construir um hábito que fica",
    resumo: "Pequeno, ancorado, com pista e sem culpa quando falha.",
    modo: "habitos",
    professor: "virtus",
    minutos: 10,
    tags: ["habito", "habitos", "constancia", "rotina", "disciplina", "motivacao"],
    fontes: ["habitos-atomicos", "tiny-habits", "lally-2010", "implementation-intentions"],
    passos: [
      {
        titulo: "Quanto tempo leva",
        fala: "Esqueça os 21 dias. A pesquisa mostra outra coisa.",
        quadro: ["Estudo de Lally et al. (2010): média de cerca de 66 dias.", "A variação foi enorme, de 18 a 254 dias.", "Falhar um dia isolado pouco atrapalhou."],
        pergunta: { texto: "Quanto tempo, em média, levou para um hábito ficar automático no estudo de Lally?", opcoes: ["21 dias", "Cerca de 66 dias", "7 dias"], certa: 1, porque: "A média foi de cerca de 66 dias, com muita variação. Planeje para meses." },
      },
      {
        titulo: "Comece pequeno demais",
        fala: "O hábito precisa caber nos seus dias ruins, não só nos bons.",
        quadro: ["Reduza o hábito ao mínimo: 2 minutos, 2 flexões, 1 página.", "Consistência vence intensidade.", "Aumente só depois que estiver automático."],
        pergunta: { texto: "Qual é a melhor versão inicial de “correr todo dia”?", opcoes: ["Correr 10 km", "Calçar o tênis e caminhar 5 minutos", "Esperar ter motivação"], certa: 1, porque: "Um passo tão pequeno que seja impossível dizer não constrói a rotina. A distância vem depois." },
      },
      {
        titulo: "Ancore numa rotina",
        fala: "Hábito novo gruda melhor em um que você já faz.",
        quadro: ["Fórmula: “Depois de [hábito atual], eu [hábito novo]”.", "Plano “se-então” aumenta a chance de cumprir (Gollwitzer, 1999).", "Seja concreto sobre quando e onde."],
        pergunta: { texto: "Qual frase é uma boa intenção de implementação?", opcoes: ["Vou tentar me exercitar mais", "Se eu servir o café da manhã, então faço 5 minutos de alongamento", "Quando der eu começo"], certa: 1, porque: "Pista concreta + ação definida transferem a decisão para o ambiente." },
      },
      {
        titulo: "Ambiente",
        fala: "Você é muito mais influenciado pelo ambiente do que gostaria de admitir.",
        quadro: ["Deixe a pista à vista: tênis ao lado da cama.", "Aumente o atrito dos hábitos ruins: o celular longe.", "Recompense logo: marque o dia na aba Hoje."],
        pergunta: { texto: "Para reduzir um hábito ruim, o ambiente deve…", opcoes: ["Facilitar o acesso", "Aumentar o atrito", "Não importar"], certa: 1, porque: "Pequenos obstáculos já reduzem muito a frequência de um comportamento." },
      },
      {
        titulo: "Quando você falhar",
        fala: "Vai falhar. A regra é o que você faz no dia seguinte.",
        quadro: ["Nunca falhe duas vezes seguidas.", "Volte com a versão mínima.", "Culpa gasta energia que o hábito precisa."],
        pergunta: { texto: "Você furou ontem. O que fazer hoje?", opcoes: ["Desistir, a sequência acabou", "Voltar com a versão mínima", "Compensar com o triplo"], certa: 1, porque: "Retomar rápido, e pequeno, protege o hábito. Compensar com exagero costuma levar à desistência." },
      },
    ],
  },
];

export const CURSO_MAP: Record<string, Curso> = Object.fromEntries(CURSOS.map((c) => [c.id, c]));

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Curso que melhor combina com um pedido ("quero aprender a dormir melhor"). */
export function buscarCurso(q: string): Curso | null {
  const termos = norm(q).split(/[^a-z0-9]+/).filter((t) => t.length >= 3);
  if (!termos.length) return null;
  let best: { c: Curso; score: number } | null = null;
  for (const c of CURSOS) {
    const alvo = norm(`${c.titulo} ${c.resumo}`);
    const score = termos.reduce((s, t) => s + (c.tags.some((g) => g.startsWith(t.slice(0, 5)) || t.startsWith(g.slice(0, 5))) ? 3 : alvo.includes(t) ? 1 : 0), 0);
    if (score > 0 && (!best || score > best.score)) best = { c, score };
  }
  return best?.c ?? null;
}

/** Nota de 0 a 100. */
export const notaFinal = (acertos: number, total: number) => (total ? Math.round((acertos / total) * 100) : 0);

/** Embaralha só a ordem de exibição das opções, sem perder qual é a certa. */
export function embaralhar(p: Pergunta, seed: number): { opcoes: string[]; certa: number } {
  const idx = p.opcoes.map((_, i) => i);
  let s = seed || 1;
  for (let i = idx.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return { opcoes: idx.map((i) => p.opcoes[i]), certa: idx.indexOf(p.certa) };
}


const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9% ]+/g, " ").replace(/\s+/g, " ").trim();
/** Distância de edição, só para tolerar um erro de digitação em palavras longas. */
function distancia(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Confere a resposta digitada de uma pergunta "completar": ignora maiúsculas, acentos e artigos; aceita 1 letra errada em palavras de 6 letras ou mais. */
export function conferirCompletar(p: Pergunta, digitado: string): boolean {
  const alvo = [p.resposta ?? "", ...(p.aceitas ?? [])].map(semAcento).filter(Boolean);
  const d = semAcento(digitado).replace(/^(o|a|os|as|um|uma) /, "");
  if (!d || !alvo.length) return false;
  return alvo.some((a) => {
    const aa = a.replace(/^(o|a|os|as|um|uma) /, "");
    if (d === aa) return true;
    return aa.length >= 6 && d.length >= 5 && distancia(d, aa) <= 1;
  });
}

/** Dica para "completar": a inicial e o tamanho da palavra, sem entregar a resposta. */
export function dicaCompletar(p: Pergunta): string {
  if (p.dica) return p.dica;
  const r = (p.resposta ?? "").trim();
  return r ? `Começa com “${r[0]}” e tem ${r.length} letras.` : "Releia os pontos do quadro.";
}
