import type { ModeId } from "./security";

export type Tipo = "livro" | "diretriz" | "estudo" | "método";
export const TIPOS: { id: Tipo; nome: string }[] = [
  { id: "livro", nome: "Livros" },
  { id: "diretriz", nome: "Diretrizes" },
  { id: "estudo", nome: "Estudos" },
  { id: "método", nome: "Métodos" },
];

export type Item = {
  id: string;
  titulo: string;
  autor: string;
  ano: string;
  tipo: Tipo;
  modos: ModeId[];
  resumo: string;
  ideias: string[];
  aplicar: string;
};

/**
 * Acervo curado: só fontes reais e conhecidas, com resumos curtos escritos pelo MAXIMUS.
 * Os resumos são uma porta de entrada, não substituem a fonte. Sem links de propósito (evita endereço desatualizado).
 */
export const LIBRARY: Item[] = [
  {
    id: "habitos-atomicos",
    titulo: "Hábitos Atômicos",
    autor: "James Clear",
    ano: "2018",
    tipo: "livro",
    modos: ["habitos", "jarvis"],
    resumo: "Mudanças pequenas e consistentes se acumulam. O foco sai da meta e vai para o sistema e a identidade.",
    ideias: ["Quatro leis: torne óbvio, atraente, fácil e satisfatório.", "Empilhe o hábito novo em um que você já faz.", "Cada ação é um voto na pessoa que você quer ser."],
    aplicar: "Escolha um hábito de 2 minutos, ancore após um hábito existente e marque o dia concluído.",
  },
  {
    id: "tiny-habits",
    titulo: "Tiny Habits (Hábitos Minúsculos)",
    autor: "BJ Fogg",
    ano: "2019",
    tipo: "livro",
    modos: ["habitos"],
    resumo: "O comportamento acontece quando motivação, habilidade e um gatilho se encontram. Diminuir o hábito é mais confiável do que aumentar a força de vontade.",
    ideias: ["Comece absurdamente pequeno.", "Ancore em uma rotina existente.", "Celebre na hora para reforçar a emoção positiva."],
    aplicar: "Depois de escovar os dentes, faça 2 flexões e diga 'bom trabalho'. Aumente só depois que estiver automático.",
  },
  {
    id: "lally-2010",
    titulo: "How are habits formed: modelling habit formation in the real world",
    autor: "Lally et al.",
    ano: "2010",
    tipo: "estudo",
    modos: ["habitos"],
    resumo: "Estudo com voluntários que acompanhou a formação de um hábito novo. Em média a automaticidade levou cerca de 66 dias, com variação enorme entre pessoas e hábitos.",
    ideias: ["Não existem '21 dias mágicos'.", "A faixa observada foi de 18 a 254 dias.", "Falhar um dia isolado pouco atrapalhou o processo."],
    aplicar: "Planeje para meses, não semanas. Se falhar, volte no dia seguinte: a regra é nunca falhar duas vezes.",
  },
  {
    id: "implementation-intentions",
    titulo: "Implementation intentions: strong effects of simple plans",
    autor: "Peter Gollwitzer",
    ano: "1999",
    tipo: "estudo",
    modos: ["habitos", "planejador", "estudos"],
    resumo: "Planos do tipo 'se acontecer X, então faço Y' aumentam a chance de cumprir a intenção, porque transferem a decisão para uma pista do ambiente.",
    ideias: ["Defina quando, onde e como.", "A pista precisa ser concreta.", "Funciona melhor em metas que você já quer cumprir."],
    aplicar: "Escreva: 'Se forem 7h e o café estiver pronto, então estudo 25 minutos na mesa da sala'.",
  },
  {
    id: "essencialismo",
    titulo: "Essencialismo",
    autor: "Greg McKeown",
    ano: "2014",
    tipo: "livro",
    modos: ["jarvis", "carreira", "planejador"],
    resumo: "Menos, porém melhor. Escolher deliberadamente o que importa e eliminar o resto, em vez de dizer sim a tudo.",
    ideias: ["Toda escolha tem custo: cada sim é um não a outra coisa.", "Pergunte se é um 'claro que sim' ou descarte.", "Proteja o tempo de reflexão."],
    aplicar: "Liste tudo o que está no seu prato, marque 3 prioridades e recuse ou adie o restante de forma educada.",
  },
  {
    id: "sete-habitos",
    titulo: "Os 7 Hábitos das Pessoas Altamente Eficazes",
    autor: "Stephen Covey",
    ano: "1989",
    tipo: "livro",
    modos: ["jarvis", "planejador", "carreira"],
    resumo: "Princípios de efetividade pessoal. Destaque para separar o importante do urgente e começar pelo fim.",
    ideias: ["Quadrantes: importante x urgente.", "Comece com o objetivo em mente.", "Primeiro o mais importante."],
    aplicar: "Reserve blocos semanais para o importante que não é urgente (saúde, estudo, relações) antes de preencher a agenda.",
  },
  {
    id: "gtd",
    titulo: "A Arte de Fazer Acontecer (Getting Things Done)",
    autor: "David Allen",
    ano: "2001",
    tipo: "livro",
    modos: ["planejador", "jarvis"],
    resumo: "Tire as tarefas da cabeça e coloque em um sistema confiável. A mente é boa para ter ideias, não para guardá-las.",
    ideias: ["Capturar, esclarecer, organizar, refletir e engajar.", "Defina a próxima ação física de cada projeto.", "A revisão semanal mantém o sistema vivo."],
    aplicar: "Faça uma revisão semanal de 30 minutos: esvazie a caixa de entrada, revise projetos e defina as próximas ações.",
  },
  {
    id: "pre-mortem",
    titulo: "Performing a Project Premortem",
    autor: "Gary Klein",
    ano: "2007",
    tipo: "método",
    modos: ["planejador", "carreira"],
    resumo: "Antes de começar, imagine que o projeto fracassou e liste por quê. Isso libera críticas que o otimismo costuma esconder.",
    ideias: ["Assuma o fracasso como fato.", "Gere as causas individualmente.", "Transforme as causas principais em salvaguardas."],
    aplicar: "Para o seu próximo objetivo, escreva 5 motivos pelos quais ele falhou e uma ação preventiva para cada.",
  },
  {
    id: "smart",
    titulo: "There's a S.M.A.R.T. way to write management's goals and objectives",
    autor: "George T. Doran",
    ano: "1981",
    tipo: "método",
    modos: ["planejador", "carreira"],
    resumo: "Metas específicas, mensuráveis, atingíveis, relevantes e com prazo. Um critério simples para evitar metas vagas.",
    ideias: ["Se não dá para medir, não dá para acompanhar.", "Prazo cria urgência saudável.", "Meta relevante é ligada a algo que você valoriza."],
    aplicar: "Troque 'quero emagrecer' por 'perder 4 kg em 12 semanas treinando 3x por semana'.",
  },
  {
    id: "locke-latham",
    titulo: "Building a practically useful theory of goal setting and task motivation",
    autor: "Edwin Locke e Gary Latham",
    ano: "2002",
    tipo: "estudo",
    modos: ["planejador", "carreira", "estudos"],
    resumo: "Revisão de décadas de pesquisa: metas específicas e desafiadoras, com feedback, tendem a melhorar o desempenho mais do que metas vagas.",
    ideias: ["Específica vence 'faça o seu melhor'.", "Desafio moderado motiva; impossível desmotiva.", "Feedback frequente sustenta o esforço."],
    aplicar: "Defina um número semanal (páginas, séries, horas) e confira o resultado todo domingo.",
  },
  {
    id: "oms-atividade",
    titulo: "Diretrizes da OMS sobre atividade física e comportamento sedentário",
    autor: "Organização Mundial da Saúde",
    ano: "2020",
    tipo: "diretriz",
    modos: ["treino"],
    resumo: "Para adultos: 150 a 300 minutos de atividade aeróbica moderada por semana (ou 75 a 150 vigorosa), mais exercícios de fortalecimento muscular em 2 ou mais dias.",
    ideias: ["Qualquer movimento conta, e mais é melhor até certo ponto.", "Reduza o tempo sentado.", "Força em 2+ dias por semana para os grandes grupos musculares."],
    aplicar: "Meta mínima: 30 minutos de caminhada rápida em 5 dias e 2 treinos de força curtos por semana.",
  },
  {
    id: "acsm-progressao",
    titulo: "Progression models in resistance training for healthy adults",
    autor: "ACSM (posicionamento)",
    ano: "2009",
    tipo: "diretriz",
    modos: ["treino"],
    resumo: "Posicionamento do Colégio Americano de Medicina do Esporte sobre como progredir o treino de força: ajustar carga, volume e frequência de forma gradual.",
    ideias: ["Progrida aos poucos, aumentando a carga quando as repetições alvo ficam fáceis.", "Frequência e volume dependem do nível de treinamento.", "Varie estímulos ao longo do tempo."],
    aplicar: "Quando completar todas as séries no topo da faixa de repetições com boa técnica, suba a carga em um degrau pequeno.",
  },
  {
    id: "schoenfeld-volume",
    titulo: "Dose-response relationship between weekly resistance training volume and increases in muscle mass",
    autor: "Schoenfeld, Ogborn e Krieger",
    ano: "2017",
    tipo: "estudo",
    modos: ["treino"],
    resumo: "Revisão sistemática e meta-análise: mais séries semanais por grupo muscular se associaram a mais ganho de massa, com retorno decrescente.",
    ideias: ["Cerca de 10 séries ou mais por semana por músculo mostraram melhores resultados que menos de 5.", "Há retorno decrescente: mais nem sempre é melhor.", "Recuperação limita o volume útil."],
    aplicar: "Comece com 10 séries por semana por grupo muscular e só aumente se estiver recuperando bem.",
  },
  {
    id: "rir-rpe",
    titulo: "Novel resistance training-specific RPE scale measuring repetitions in reserve",
    autor: "Zourdos et al.",
    ano: "2016",
    tipo: "estudo",
    modos: ["treino"],
    resumo: "Propõe uma escala de esforço baseada em quantas repetições ainda restariam antes da falha (RIR), útil para regular intensidade sem ir sempre ao limite.",
    ideias: ["RIR 0 = falha; RIR 2 = duas repetições sobrando.", "Boa parte do trabalho útil fica entre RIR 1 e 3.", "A percepção melhora com a prática."],
    aplicar: "Termine a maioria das séries com 1 a 3 repetições de reserva e anote o RIR no caderno de treino.",
  },
  {
    id: "guia-alimentar",
    titulo: "Guia Alimentar para a População Brasileira",
    autor: "Ministério da Saúde",
    ano: "2014",
    tipo: "diretriz",
    modos: ["nutricao"],
    resumo: "Orienta comer alimentos in natura e minimamente processados, limitar processados e evitar ultraprocessados, e valorizar o ato de cozinhar e comer em companhia.",
    ideias: ["Base da alimentação: feijão, arroz, frutas, legumes, ovos, carnes e água.", "Evite ultraprocessados.", "Coma com regularidade, com atenção e, se possível, acompanhado."],
    aplicar: "Monte o prato com metade de legumes e verduras e prefira ingredientes a produtos prontos.",
  },
  {
    id: "mifflin",
    titulo: "A new predictive equation for resting energy expenditure in healthy individuals",
    autor: "Mifflin et al.",
    ano: "1990",
    tipo: "estudo",
    modos: ["nutricao"],
    resumo: "Equação de predição do gasto energético de repouso usada por muitos profissionais. É uma estimativa: o gasto real varia entre pessoas.",
    ideias: ["Usa peso, altura, idade e sexo.", "Multiplique por um fator de atividade para estimar o gasto total.", "Ajuste pelo resultado real de 2 a 3 semanas."],
    aplicar: "Use o Laboratório para estimar, acompanhe o peso por 2 semanas e corrija as calorias conforme o resultado.",
  },
  {
    id: "issn-proteina",
    titulo: "ISSN position stand: protein and exercise",
    autor: "Jäger et al. (ISSN)",
    ano: "2017",
    tipo: "diretriz",
    modos: ["nutricao", "treino"],
    resumo: "Posicionamento da Sociedade Internacional de Nutrição Esportiva: para a maioria de quem treina, 1,4 a 2,0 g de proteína por kg ao dia é suficiente e seguro para pessoas saudáveis.",
    ideias: ["Distribua a proteína ao longo do dia.", "Fontes de alta qualidade ajudam.", "Quem tem doença renal deve falar com o médico antes."],
    aplicar: "Para 70 kg, mire entre 100 e 140 g por dia, distribuídos em 3 a 4 refeições.",
  },
  {
    id: "sono-7h",
    titulo: "Recommended amount of sleep for a healthy adult",
    autor: "Watson et al. (AASM e SRS)",
    ano: "2015",
    tipo: "diretriz",
    modos: ["sono"],
    resumo: "Consenso de duas sociedades de sono: adultos devem dormir 7 horas ou mais por noite, de forma regular, para saúde ideal.",
    ideias: ["Dormir menos de 7 horas regularmente se associa a piores desfechos de saúde.", "Regularidade importa tanto quanto duração.", "Necessidade varia entre pessoas."],
    aplicar: "Defina um horário fixo para acordar, conte 7,5 a 8 horas para trás e proteja esse horário de dormir.",
  },
  {
    id: "tcc-i",
    titulo: "Terapia cognitivo-comportamental para insônia (TCC-I)",
    autor: "Diretriz do American College of Physicians (Qaseem et al.)",
    ano: "2016",
    tipo: "diretriz",
    modos: ["sono"],
    resumo: "A diretriz recomenda a TCC-I como tratamento de primeira linha para insônia crônica em adultos, antes de medicamentos.",
    ideias: ["Controle de estímulos: cama é para dormir.", "Horário regular de levantar.", "Restrição do tempo na cama, com orientação profissional."],
    aplicar: "Se não dormir em cerca de 20 minutos, levante, faça algo calmo com pouca luz e volte quando sentir sono. Insônia persistente: procure um profissional.",
  },
  {
    id: "balban-2023",
    titulo: "Brief structured respiration practices enhance mood and reduce physiological arousal",
    autor: "Balban et al.",
    ano: "2023",
    tipo: "estudo",
    modos: ["mente", "sono"],
    resumo: "Ensaio randomizado em que 5 minutos diários de respiração estruturada melhoraram o humor. A prática de 'suspiro cíclico' (inspirações duplas e expiração longa) teve o maior efeito sobre o humor entre as comparadas.",
    ideias: ["Cinco minutos por dia já foram suficientes no estudo.", "Expirar mais longo que inspirar tende a acalmar.", "É uma ferramenta de apoio, não tratamento."],
    aplicar: "Use o instrumento de respiração do Laboratório por 5 minutos quando sentir tensão.",
  },
  {
    id: "mbsr",
    titulo: "Full Catastrophe Living (programa MBSR)",
    autor: "Jon Kabat-Zinn",
    ano: "1990",
    tipo: "livro",
    modos: ["mente"],
    resumo: "Apresenta a redução do estresse baseada em atenção plena: observar pensamentos e sensações no momento presente, sem julgamento.",
    ideias: ["Atenção à respiração como âncora.", "Observar o pensamento sem se fundir a ele.", "Prática regular de poucos minutos já constrói o hábito."],
    aplicar: "Sente 5 minutos, observe a respiração e, quando a mente divagar, volte sem se criticar.",
  },
  {
    id: "beck-tcc",
    titulo: "Cognitive Therapy of Depression",
    autor: "Aaron Beck et al.",
    ano: "1979",
    tipo: "livro",
    modos: ["mente"],
    resumo: "Base da terapia cognitiva: emoções são influenciadas por pensamentos automáticos, que podem ser identificados e testados contra a realidade.",
    ideias: ["Situação, pensamento, emoção, comportamento.", "Procure evidências a favor e contra o pensamento.", "Escreva uma alternativa mais equilibrada."],
    aplicar: "Anote um pensamento incômodo, as evidências a favor e contra e uma versão mais realista. Em sofrimento intenso, busque um psicólogo.",
  },
  {
    id: "mindset",
    titulo: "Mindset: a nova psicologia do sucesso",
    autor: "Carol Dweck",
    ano: "2006",
    tipo: "livro",
    modos: ["mente", "estudos", "carreira"],
    resumo: "Propõe que enxergar habilidades como desenvolvíveis ajuda a persistir diante de dificuldades. Pesquisas posteriores mostram efeitos de intervenções geralmente modestos.",
    ideias: ["Elogie o processo e a estratégia, não o talento.", "Erros são informação.", "O efeito prático é real, mas moderado."],
    aplicar: "Troque 'não sou bom nisso' por 'ainda não domino isso' e defina a próxima prática concreta.",
  },
  {
    id: "psicologia-financeira",
    titulo: "A Psicologia Financeira",
    autor: "Morgan Housel",
    ano: "2020",
    tipo: "livro",
    modos: ["financas"],
    resumo: "Dinheiro é mais comportamento do que conhecimento. Poupar, ter margem de segurança e evitar riscos que podem te tirar do jogo importam mais do que acertar o melhor investimento.",
    ideias: ["Ter margem de segurança.", "Riqueza é o que você não gasta.", "Pense em décadas, não em meses."],
    aplicar: "Automatize uma transferência para a poupança no dia do pagamento, antes de gastar.",
  },
  {
    id: "homem-mais-rico",
    titulo: "O Homem Mais Rico da Babilônia",
    autor: "George S. Clason",
    ano: "1926",
    tipo: "livro",
    modos: ["financas"],
    resumo: "Parábolas sobre dinheiro. A lição central e mais citada é 'pague-se primeiro': separar uma parcela da renda antes de gastar.",
    ideias: ["Separe uma parcela fixa da renda (a obra sugere um décimo).", "Controle os gastos.", "Faça o dinheiro trabalhar para você de forma prudente."],
    aplicar: "Defina um percentual fixo, mesmo pequeno, e transfira assim que o salário entrar.",
  },
  {
    id: "all-your-worth",
    titulo: "All Your Worth (regra 50/30/20)",
    autor: "Elizabeth Warren e Amelia Warren Tyagi",
    ano: "2005",
    tipo: "método",
    modos: ["financas"],
    resumo: "Divide a renda líquida em aproximadamente 50% necessidades, 30% desejos e 20% poupança e dívidas. É um ponto de partida, não uma lei.",
    ideias: ["Necessidades primeiro.", "Poupança e quitação de dívidas somam 20%.", "Adapte os percentuais à sua realidade."],
    aplicar: "Calcule no Laboratório e ajuste: se as necessidades passam de 50%, ataque o maior custo fixo.",
  },
  {
    id: "reserva-emergencia",
    titulo: "Reserva de emergência",
    autor: "Prática comum de educação financeira",
    ano: "—",
    tipo: "método",
    modos: ["financas"],
    resumo: "Guardar entre 3 e 6 meses do custo de vida em um lugar seguro e com liquidez diária. Quem tem renda variável costuma mirar o topo da faixa.",
    ideias: ["Base de qualquer plano financeiro.", "Liquidez e segurança importam mais que rendimento.", "Não é para investir em risco."],
    aplicar: "Some seus gastos mensais essenciais, multiplique por 6 e guarde um valor fixo por mês até chegar lá.",
  },
  {
    id: "rapido-devagar",
    titulo: "Rápido e Devagar: Duas formas de pensar",
    autor: "Daniel Kahneman",
    ano: "2011",
    tipo: "livro",
    modos: ["jarvis", "financas", "carreira"],
    resumo: "Descreve dois modos de pensar, um rápido e intuitivo, outro lento e analítico, e vários vieses que distorcem decisões.",
    ideias: ["Intuição falha em situações novas ou com incentivos enganosos.", "Viés de confirmação, ancoragem e aversão à perda.", "Desacelere em decisões grandes."],
    aplicar: "Em decisões grandes, espere 24 horas e escreva o argumento contrário antes de decidir.",
  },
  {
    id: "deep-work",
    titulo: "Trabalho Focado (Deep Work)",
    autor: "Cal Newport",
    ano: "2016",
    tipo: "livro",
    modos: ["carreira", "estudos"],
    resumo: "A capacidade de se concentrar sem distração em tarefas difíceis é rara e valiosa. Protege-se com rotina e com limites para o trabalho superficial.",
    ideias: ["Reserve blocos de foco sem celular.", "Defina um ritual de início e fim.", "Meça as horas de foco por semana."],
    aplicar: "Bloqueie 90 minutos pela manhã, celular em outro cômodo, uma única tarefa difícil.",
  },
  {
    id: "designing-life",
    titulo: "Designing Your Life",
    autor: "Bill Burnett e Dave Evans",
    ano: "2016",
    tipo: "livro",
    modos: ["carreira", "jarvis"],
    resumo: "Aplica pensamento de design à carreira e à vida: prototipar caminhos pequenos em vez de buscar a decisão perfeita.",
    ideias: ["Teste hipóteses com conversas e experiências curtas.", "Escreva três versões de vida para os próximos cinco anos.", "Registre o que dá energia e o que drena."],
    aplicar: "Marque 2 conversas com pessoas que fazem o trabalho que você considera e pergunte como é o dia a dia.",
  },
  {
    id: "pratica-deliberada",
    titulo: "The role of deliberate practice in the acquisition of expert performance",
    autor: "Ericsson, Krampe e Tesch-Römer",
    ano: "1993",
    tipo: "estudo",
    modos: ["estudos", "carreira", "treino"],
    resumo: "Maestria vem de prática com objetivo claro, feedback imediato e tarefas ligeiramente além do nível atual, não de repetição automática.",
    ideias: ["Isole a parte difícil e repita com atenção.", "Busque feedback rápido.", "Descanse: a prática intensa tem limite diário."],
    aplicar: "Escolha a sub-habilidade mais fraca, treine 30 a 45 minutos com atenção plena e peça feedback.",
  },
  {
    id: "make-it-stick",
    titulo: "Make It Stick: The Science of Successful Learning",
    autor: "Peter Brown, Henry Roediger e Mark McDaniel",
    ano: "2014",
    tipo: "livro",
    modos: ["estudos"],
    resumo: "Reúne evidências de que recuperar a informação da memória, espaçar as revisões e alternar assuntos aprendem melhor do que reler e grifar.",
    ideias: ["Teste a si mesmo em vez de reler.", "Espace as revisões.", "Alterne tipos de problema (intercalação)."],
    aplicar: "Depois de estudar, feche o material e escreva tudo o que lembra. Só então confira.",
  },
  {
    id: "mind-for-numbers",
    titulo: "A Mind for Numbers",
    autor: "Barbara Oakley",
    ano: "2014",
    tipo: "livro",
    modos: ["estudos"],
    resumo: "Estratégias práticas de aprendizagem, como alternar foco e descanso, dividir o conteúdo em blocos e lidar com procrastinação.",
    ideias: ["Modo focado e modo difuso.", "Agrupar o conteúdo em blocos (chunking).", "Pomodoro contra a procrastinação."],
    aplicar: "Estude em blocos de 25 minutos e use as pausas para caminhar, deixando a mente difusa trabalhar.",
  },
  {
    id: "ebbinghaus",
    titulo: "Über das Gedächtnis (Sobre a memória)",
    autor: "Hermann Ebbinghaus",
    ano: "1885",
    tipo: "estudo",
    modos: ["estudos"],
    resumo: "Primeiros experimentos sobre memória. Mostrou que o esquecimento é rápido no início e desacelera, e que revisar fortalece o traço.",
    ideias: ["Curva do esquecimento.", "Revisões espaçadas fixam melhor.", "O efeito de espaçamento foi replicado muitas vezes desde então."],
    aplicar: "Use o instrumento de revisão do Laboratório para agendar 1, 3, 7, 14, 30 e 60 dias.",
  },
  {
    id: "pomodoro",
    titulo: "Técnica Pomodoro",
    autor: "Francesco Cirillo",
    ano: "anos 1980",
    tipo: "método",
    modos: ["estudos", "carreira", "planejador"],
    resumo: "Trabalhar em blocos de cerca de 25 minutos com pausas curtas de 5, e uma pausa maior a cada quatro blocos.",
    ideias: ["Um bloco, uma tarefa.", "A pausa faz parte do método.", "Registre quantos blocos você completa."],
    aplicar: "Programe um cronômetro de 25 minutos, esconda o celular e anote a tarefa antes de começar.",
  },
  {
    id: "niveis-evidencia",
    titulo: "Níveis de evidência (CEBM, Oxford)",
    autor: "Centre for Evidence-Based Medicine",
    ano: "—",
    tipo: "método",
    modos: ["jarvis", "treino", "nutricao", "mente"],
    resumo: "Classificação que ordena tipos de estudo pela confiança que merecem: revisões sistemáticas e ensaios randomizados no topo, opinião de especialista na base.",
    ideias: ["Um estudo isolado raramente decide.", "Revisão sistemática reúne vários estudos.", "Tamanho do efeito importa tanto quanto 'ser significativo'."],
    aplicar: "Antes de acreditar numa manchete, procure se há revisão sistemática ou meta-análise sobre o tema.",
  },
  {
    id: "roda-da-vida",
    titulo: "Roda da Vida",
    autor: "Ferramenta clássica de coaching",
    ano: "—",
    tipo: "método",
    modos: ["jarvis", "planejador"],
    resumo: "Você dá uma nota de 0 a 10 a cada área da vida e enxerga os desequilíbrios no gráfico. Serve para escolher onde investir energia agora.",
    ideias: ["Nota é percepção sua, não verdade absoluta.", "Escolha 1 ou 2 áreas, não todas.", "Repita a cada trimestre."],
    aplicar: "Preencha a Roda no Laboratório e peça ao MAXIMUS um plano para a área mais baixa.",
  },
];

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

const haystack = (i: Item) => norm([i.titulo, i.autor, i.ano, i.tipo, i.resumo, i.ideias.join(" "), i.aplicar].join(" "));
const INDEX = new Map(LIBRARY.map((i) => [i.id, haystack(i)]));

export type Filtro = { q?: string; tipo?: Tipo | "todos"; modo?: ModeId | "todos"; favoritos?: string[]; soFavoritos?: boolean };

/** Busca sem acento e sem diferença de maiúsculas; todos os termos precisam aparecer. Título pesa mais. */
export function searchLibrary({ q = "", tipo = "todos", modo = "todos", favoritos = [], soFavoritos = false }: Filtro): Item[] {
  const termos = norm(q).split(/\s+/).filter(Boolean).slice(0, 8);
  return LIBRARY.map((i) => {
    if (tipo !== "todos" && i.tipo !== tipo) return null;
    if (modo !== "todos" && !i.modos.includes(modo)) return null;
    if (soFavoritos && !favoritos.includes(i.id)) return null;
    const h = INDEX.get(i.id) ?? "";
    if (!termos.every((t) => h.includes(t))) return null;
    const titulo = norm(i.titulo + " " + i.autor);
    const score = termos.reduce((s, t) => s + (titulo.includes(t) ? 3 : 1), 0);
    return { i, score };
  })
    .filter((x): x is { i: Item; score: number } => x !== null)
    .sort((a, b) => b.score - a.score || a.i.titulo.localeCompare(b.i.titulo, "pt-BR"))
    .map((x) => x.i);
}

const STOP = new Set(["para", "como", "qual", "quais", "quando", "quanto", "quanta", "porque", "pode", "funciona", "sobre", "mais", "menos", "muito", "tempo", "leva", "isso", "esse", "essa", "minha", "meu", "uma", "umas", "uns", "com", "sem", "que", "dos", "das", "nos", "nas", "vale", "faz"]);

/** Busca tolerante para perguntas em linguagem natural: pontua por quantos termos relevantes aparecem (qualquer um serve). */
export function relatedTo(q: string, limit = 3): Item[] {
  const stem = (t: string) => (t.length > 5 ? t.slice(0, t.length - 1) : t); // "habito" casa com "habitos"
  const termos = [...new Set(norm(q).split(/[^a-z0-9]+/).filter((t) => t.length >= 4 && !STOP.has(t)).map(stem))].slice(0, 10);
  if (!termos.length) return [];
  return LIBRARY.map((i) => {
    const h = INDEX.get(i.id) ?? "";
    const titulo = norm(i.titulo);
    const score = termos.reduce((s, t) => s + (titulo.includes(t) ? 3 : h.includes(t) ? 1 : 0), 0);
    return { i, score };
  })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.i);
}
