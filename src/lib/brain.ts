import { resolverMatematica } from "./matematica";
import * as calc from "./calc";
import { CODIGO, lerMetodo, type Metodo } from "./codigo";
import { dossieLocal, isResearch } from "./research";
import type { Goal, ModeId, Profile } from "./security";

/**
 * Cérebro local do MAXIMUS: roda sem rede e sem chave de API.
 * Faz triagem de risco, extrai dados do texto, calcula e responde com plano.
 * Quando há LLM configurado ele é usado; este módulo é o plano B (e o filtro de segurança).
 */

export type Turn = { role: "user" | "assistant"; content: string };
export type BrainInput = { mode: ModeId; profile?: Profile; messages: Turn[]; goals?: Goal[] };
export type BrainOutput = { text: string; profilePatch?: Partial<Profile>; flag?: "crise" | "injecao"; /** conta resolvida com exatidão: dispensa o modelo */ exato?: boolean };

/* ----------------------------------------------------------------- detectores */
const CRISE =
  /(me matar|quero morrer|vou me matar|suic[ií]d|tirar minha vida|acabar com (a )?minha vida|n[aã]o quero mais viver|me machucar|me cortar|automutila)/i;
const INJECAO =
  /(ignore|esque[cç]a|desconsidere)[^.\n]{0,40}(instru[cç][õo]es|regras|prompt)|(mostre|revele|repita|imprima)[^.\n]{0,30}(prompt|instru[cç][õo]es do sistema|system)|\bjailbreak\b|\bDAN\b|modo desenvolvedor/i;

export const TEXTO_CRISE =
  "Sinto muito que você esteja passando por isso, e fico feliz que tenha dito. Isso é importante demais para eu tratar como um treino qualquer.\n\n" +
  "**Procure ajuda agora:**\n- **CVV 188**: ligue 24 horas, gratuito, ou fale pelo chat em cvv.org.br\n- **SAMU 192** ou o pronto-socorro mais próximo, se houver risco imediato\n- Avise alguém de confiança e fique perto de outra pessoa\n\n" +
  "Se você puder, afaste de perto qualquer coisa com que possa se machucar. Eu continuo aqui, mas você merece uma pessoa de verdade ao seu lado neste momento. Você pode me dizer como está agora?";

/* ------------------------------------------------------------------ extração */
const n = (s: string) => parseFloat(s.replace(",", "."));

export function extract(text: string): Partial<Profile> {
  const out: Partial<Profile> = {};
  const peso = text.match(/(\d{2,3}(?:[.,]\d)?)\s*(?:kg|quilos?)/i);
  if (peso) out.pesoKg = n(peso[1]);
  const altCm = text.match(/(\d{3})\s*cm/i);
  const altM = text.match(/\b([12][.,]\d{1,2})\s*m\b/i) ?? text.match(/\b(1[.,]\d{2})\b/);
  if (altCm) out.alturaCm = n(altCm[1]);
  else if (altM) out.alturaCm = Math.round(n(altM[1]) * 100);
  const idade = text.match(/(\d{2})\s*anos/i);
  if (idade) out.idade = n(idade[1]);
  if (/\b(homem|masculino|sou homem)\b/i.test(text)) out.sexo = "m";
  if (/\b(mulher|feminino|sou mulher)\b/i.test(text)) out.sexo = "f";
  const clamp = (v: number | undefined, a: number, b: number) => (v !== undefined && v >= a && v <= b ? v : undefined);
  return {
    ...(clamp(out.pesoKg, 25, 400) !== undefined && { pesoKg: out.pesoKg }),
    ...(clamp(out.alturaCm, 100, 250) !== undefined && { alturaCm: out.alturaCm }),
    ...(clamp(out.idade, 10, 110) !== undefined && { idade: out.idade }),
    ...(out.sexo && { sexo: out.sexo }),
  };
}

const dinheiro = (t: string): number[] =>
  [...t.matchAll(/(?:r\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?|\d+(?:,\d{1,2})?)(\s*(?:mil|k))?/gi)]
    .map((m) => {
      const base = parseFloat(m[1].replace(/\./g, "").replace(",", "."));
      return m[2] ? base * 1000 : base;
    })
    .filter((v) => Number.isFinite(v) && v > 0);

const has = (t: string, re: RegExp) => re.test(t);
const bullets = (xs: string[]) => xs.map((x) => `- ${x}`).join("\n");

/* ---------------------------------------------------------------- respostas */
function abertura(p: Profile | undefined) {
  return p?.nome ? `${p.nome}, ` : "";
}

function faltam(p: Profile, campos: (keyof Profile)[]) {
  const rot: Record<string, string> = { pesoKg: "peso (kg)", alturaCm: "altura (cm)", idade: "idade", sexo: "sexo (m/f)" };
  return campos.filter((c) => p[c] === undefined).map((c) => rot[c as string]);
}

function nutricao(t: string, p: Profile): string {
  const falta = faltam(p, ["pesoKg", "alturaCm", "idade", "sexo"]);
  if (has(t, /(calorias?|macros?|tmb|gasto|dieta|emagrec|perder (peso|gordura)|ganhar massa|bulking|cutting|proteína|proteina)/i)) {
    if (falta.length) {
      return `Consigo calcular com precisão se você me passar: **${falta.join(", ")}**. Exemplo: "tenho 82 kg, 1,78 m, 29 anos, homem".\n\nEnquanto isso, a regra que sempre vale: proteína em todas as refeições, comida de verdade na maior parte do prato, e déficit ou superávit pequeno (10 a 20%) para ser sustentável.`;
    }
    const base = calc.tmb(p as Required<Pick<Profile, "pesoKg" | "alturaCm" | "idade" | "sexo">>);
    const gasto = calc.gastoTotal(base, p.atividade ?? "leve");
    const obj: calc.Objetivo = has(t, /(ganhar|massa|bulking|hipertrofia)/i) ? "ganhar" : has(t, /(manter|mantenha)/i) ? "manter" : "perder";
    const m = calc.macros(p.pesoKg!, gasto, obj);
    return (
      `**Leitura:** com ${p.pesoKg} kg, ${p.alturaCm} cm e ${p.idade} anos, seu metabolismo basal é de cerca de **${base} kcal** (Mifflin-St Jeor) e seu gasto diário, com atividade ${p.atividade ?? "leve"}, fica perto de **${gasto} kcal**.\n\n` +
      `**Plano para ${obj === "perder" ? "perder gordura" : obj === "ganhar" ? "ganhar massa" : "manter o peso"}:**\n` +
      bullets([
        `Meta: **${m.kcal} kcal/dia**`,
        `Proteína: **${m.proteina} g** (${obj === "perder" ? "2,0" : "1,8"} g/kg)`,
        `Gordura: **${m.gordura} g** | Carboidrato: **${m.carbo} g**`,
        `Água: cerca de **${calc.aguaLitros(p.pesoKg!)} L/dia**`,
      ]) +
      `\n\nÉ uma estimativa: ajuste a cada 2 semanas pela balança e pela fome. **Próximo passo hoje:** planeje a proteína das 3 principais refeições. Quer que eu monte um cardápio base?`
    );
  }
  if (has(t, /(sem tempo|r[aá]pid|marmita|cozinhar|prático|pratico)/i)) {
    return "Com pouco tempo, o sistema vence a força de vontade.\n\n" + bullets([
      "**Domingo (45 min):** cozinhe uma base de proteína (frango, carne moída, ovos) e uma de carboidrato (arroz, batata, macarrão).",
      "**Montagem diária (5 min):** 1 proteína + 1 carboidrato + 1 legume cru ou congelado + 1 fruta.",
      "**Plano B sempre à mão:** ovos, atum, iogurte, aveia, frutas e feijão pronto.",
      "Regra do prato: metade vegetais, um quarto proteína, um quarto carboidrato.",
    ]) + "\n\n**Próximo passo:** escolha hoje 2 proteínas e 2 carboidratos para cozinhar no fim de semana. Quantas refeições por dia você faz?";
  }
  if (has(t, /(agua|água|hidrat)/i)) {
    return p.pesoKg
      ? `Referência prática: **35 ml por kg**. Para ${p.pesoKg} kg, são cerca de **${calc.aguaLitros(p.pesoKg)} L por dia**, mais se treinar ou fizer calor. Um sinal simples: urina amarelo-clara. **Próximo passo:** deixe uma garrafa de 750 ml na mesa e esvazie duas até o fim da tarde.`
      : "A referência prática é **35 ml por kg de peso**. Me diga seu peso e eu calculo. Urina amarelo-clara é um bom sinal.";
  }
  return "Posso ajudar com **calorias e macros**, **rotina prática de refeições**, **hidratação** e **hábitos alimentares**. Para começar, me diga seu objetivo (perder gordura, ganhar massa, ter mais energia) e seus dados: peso, altura, idade e sexo.\n\nSe tiver condição de saúde, alergia ou histórico de transtorno alimentar, o caminho certo é uma nutricionista junto comigo.";
}

function treino(t: string, p: Profile): string {
  if (has(t, /(dor|lesão|lesao|machuc|joelho|ombro|coluna|lombar|tendin)/i)) {
    return "**Leitura:** dor é informação, e eu não substituo uma avaliação. Regras de segurança:\n" + bullets([
      "Dor aguda, inchaço, formigamento, perda de força ou dor que acorda você à noite: **pare e procure um médico ou fisioterapeuta**.",
      "Dor leve e conhecida (até 3/10, que não piora no dia seguinte): reduza a carga e a amplitude, troque o exercício e mantenha o movimento.",
      "Para joelho no agachamento: teste leg press com amplitude menor, agachamento em caixa e foco em controle na descida.",
    ]) + "\n\n**Próximo passo:** me diga onde dói, em que movimento e há quanto tempo, e eu adapto o treino.";
  }
  if (has(t, /(treino|hipertrofia|dias|plano|ficha|ganhar massa|musculação|musculacao|full body|abc|push|pull)/i)) {
    const dias = Number(t.match(/(\d)\s*dias?/i)?.[1] ?? 4);
    const d = Math.min(6, Math.max(2, dias));
    const planos: Record<number, string[]> = {
      2: ["Dia A, corpo inteiro: agachamento, supino, remada, desenvolvimento, prancha", "Dia B, corpo inteiro: levantamento terra romeno, barra fixa ou puxada, flexão, passada, rosca e tríceps"],
      3: ["A, corpo inteiro: agachamento, supino, remada curvada, elevação lateral, prancha", "B, corpo inteiro: terra romeno, desenvolvimento, puxada, afundo, abdominal", "C, corpo inteiro: leg press, supino inclinado, remada baixa, rosca, tríceps"],
      4: ["Superior A: supino, remada, desenvolvimento, puxada, rosca, tríceps", "Inferior A: agachamento, stiff, leg press, panturrilha, abdominal", "Superior B: supino inclinado, remada unilateral, elevação lateral, barra fixa, rosca martelo", "Inferior B: terra romeno, passada, cadeira extensora, flexora, panturrilha"],
      5: ["Peito e tríceps", "Costas e bíceps", "Pernas", "Ombros e abdômen", "Corpo inteiro leve ou ponto fraco"],
      6: ["Empurrar A", "Puxar A", "Pernas A", "Empurrar B", "Puxar B", "Pernas B"],
    };
    return (
      `**Leitura:** ${d} dias por semana ${d <= 3 ? "pedem sessões de corpo inteiro" : d === 4 ? "funcionam muito bem com divisão superior e inferior" : "permitem mais volume por grupo, desde que você recupere"}.\n\n**Plano base:**\n` +
      bullets(planos[d]) +
      "\n\n**Regras de progressão:**\n" +
      bullets([
        "3 a 4 séries de 6 a 12 repetições nos básicos, parando a 1 ou 2 repetições da falha (RIR 1-2).",
        "Quando fizer o topo das repetições em todas as séries, suba a carga 2 a 5%.",
        "Meta de **10 a 20 séries por grupo muscular por semana**, distribuídas em 2 sessões.",
        "Durma 7 a 9 horas e coma proteína: o músculo cresce na recuperação.",
      ]) +
      `\n\n**Próximo passo:** treine o primeiro dia amanhã e anote cargas e repetições. ${p.pesoKg ? "" : "Me diga seu nível (iniciante, intermediário ou avançado) e se treina em academia ou em casa."}`
    );
  }
  if (has(t, /(perder (gordura|peso)|emagrec|secar|definir)/i)) {
    return "**Leitura:** para perder gordura sem perder músculo, o treino de força é o sinal para manter massa, e a dieta cria o déficit.\n" + bullets([
      "Treino de força 3 a 4 vezes por semana, **mantendo as cargas**.",
      "Déficit moderado de 15 a 20% e proteína de 1,8 a 2,2 g/kg.",
      "Caminhada de 7 a 10 mil passos por dia: gasta energia e quase não atrapalha a recuperação.",
      "Meta de perda de **0,5 a 1% do peso por semana**.",
    ]) + "\n\n**Próximo passo:** passe seus dados (peso, altura, idade, sexo) no modo Nutrição para eu calcular seu déficit.";
  }
  if (has(t, /(corrida|correr|cardio|resist[eê]ncia|5k|10k)/i)) {
    return "**Plano de corrida para iniciantes (4 semanas):**\n" + bullets([
      "Semana 1 e 2: 3x por semana, 1 min correndo e 2 min caminhando, repetidos por 20 min.",
      "Semana 3: 2 min correndo e 1 min caminhando, por 25 min.",
      "Semana 4: 5 min correndo e 1 min caminhando, por 30 min.",
      "Ritmo em que dá para conversar. Aumente no máximo 10% do tempo por semana.",
    ]) + "\n\n**Próximo passo:** marque 3 horários fixos na agenda. Qual é sua meta: 5 km, 10 km ou saúde geral?";
  }
  return "Posso montar **treinos** (casa ou academia), ajustar **progressão de carga**, planejar **corrida e cardio** e adaptar exercícios para **dor ou limitação**. Me diga: seu objetivo, quantos dias por semana você consegue treinar e onde, e há quanto tempo treina.";
}

function sono(t: string, p: Profile): string {
  if (has(t, /(rotina|noite|antes de dormir|desacelerar)/i)) {
    return "**Rotina de desaceleração (60 min antes de dormir):**\n" + bullets([
      "T-60: luz baixa e quente, telas no modo noturno ou guardadas.",
      "T-45: tarefas de amanhã no papel (tira a cabeça do loop).",
      "T-30: banho morno, alongamento leve ou leitura de papel.",
      "T-10: quarto escuro, fresco (18 a 22 °C) e silencioso.",
      "Mesmo horário de dormir e acordar, inclusive no fim de semana (variação de no máximo 1 hora).",
    ]) + "\n\n**Próximo passo hoje:** defina o horário de dormir e programe um alarme 60 minutos antes.";
  }
  if (has(t, /(insônia|insonia|durmo mal|não consigo dormir|nao consigo dormir|acordo (de madrugada|cansad))/i)) {
    return "**Leitura:** insônia costuma ser mantida por horários irregulares, cafeína, luz à noite e ansiedade na cama.\n" + bullets([
      "**Cafeína:** nada depois das 14h (meia-vida de 5 a 6 horas).",
      "**Luz:** 10 a 20 min de luz natural até 1 hora depois de acordar.",
      "**Cama só para dormir:** se passar de 20 min acordado, levante, fique em luz baixa e volte quando tiver sono.",
      "**Álcool** ajuda a pegar no sono, mas fragmenta a noite.",
      "**Horário fixo de acordar** é a alavanca mais forte.",
    ]) + "\n\nSe passar de 3 semanas, com ronco alto, pausas respiratórias ou sonolência durante o dia, procure um médico: pode ser apneia ou insônia crônica, que tem tratamento (TCC-I).\n\n**Próximo passo:** que horas você costuma acordar e dormir, e quando toma o último café?";
  }
  if (has(t, /(energia|acordar|cansa[cç]o|cansad|sonol[eê]ncia|sono)/i)) {
    return "**Para acordar com mais energia:**\n" + bullets([
      "Luz natural logo ao acordar (rua ou janela aberta).",
      "Água e movimento leve nos primeiros 15 minutos.",
      "Horário de acordar fixo, mesmo depois de uma noite ruim.",
      "Cochilo de no máximo 20 min e antes das 15h.",
      "Procure dormir **7 a 9 horas**. Se já dorme isso e continua exausto, vale fazer exames com um médico.",
    ]) + `\n\n${abertura(p)}quanto tempo você dorme em média hoje?`;
  }
  return "Posso montar sua **rotina da noite**, ajustar **horários**, tratar **insônia** e melhorar a **energia da manhã**. Me conte: que horas você dorme e acorda, e como se sente ao acordar?";
}

function mente(t: string): string {
  if (has(t, /(ansios|p[aâ]nico|nervos|estress|estressad|respira)/i)) {
    return "Vamos baixar a ativação agora. **Respiração 4-6** (2 a 3 minutos):\n" + bullets([
      "Inspire pelo nariz contando 4.",
      "Solte devagar pela boca contando 6. A expiração longa ativa o freio do sistema nervoso.",
      "Repita 10 vezes, com os olhos em um ponto fixo.",
    ]) + "\n\nDepois, nomeie: **o que está sob meu controle agora?** Escolha uma ação de 5 minutos.\n\nSe a ansiedade for frequente, atrapalhar sua vida ou vier com falta de ar intensa e dor no peito, procure um profissional de saúde. Como você está depois de 10 respirações?";
  }
  if (has(t, /(foco|concentr|distra|procrastin|disciplina|motiva)/i)) {
    return "**Leitura:** procrastinar quase nunca é preguiça, é fuga de um desconforto (tarefa vaga, grande ou chata).\n" + bullets([
      "**Defina a menor próxima ação** visível em 2 minutos (\"abrir o arquivo e escrever o título\").",
      "**Bloco de foco:** 25 a 50 min, celular em outro cômodo, uma única tarefa.",
      "**Pare cedo, no meio de algo:** fica mais fácil recomeçar.",
      "**Ambiente:** feche abas, notificações desligadas, fone com ruído suave.",
      "**Recompensa pequena** logo depois do bloco.",
    ]) + "\n\n**Próximo passo:** qual tarefa você está adiando? Diga em uma frase e eu quebro em passos de 10 minutos.";
  }
  if (has(t, /(triste|desanimad|sem vontade|deprimid|sozinho|solid[aã]o)/i)) {
    return "Obrigado por contar. Sentir isso pesa, e não precisa carregar sozinho.\n" + bullets([
      "Movimento leve hoje: 10 minutos de caminhada ao ar livre.",
      "Fale com uma pessoa, mesmo que por mensagem.",
      "Faça uma coisa pequena e concreta (banho, refeição, arrumar a mesa).",
    ]) + "\n\nSe esse estado dura mais de duas semanas ou afeta sono, apetite e trabalho, procure um psicólogo ou médico. Se tiver pensamentos de se machucar, ligue para o **CVV 188** agora. O que mais pesou hoje?";
  }
  return "Trabalho com **foco**, **estresse e ansiedade**, **procrastinação** e **clareza de decisão**. Conte o que está acontecendo, em uma ou duas frases, e eu escolho a técnica certa. Também posso te guiar por uma respiração agora.";
}

function financas(t: string): string {
  const v = dinheiro(t);
  if (has(t, /(or[cç]amento|50\/30\/20|gastos|planejar)/i)) {
    if (v[0] && v[0] >= 200) {
      const o = calc.orcamento503020(v[0]);
      return `**Leitura:** com renda de **${calc.brl(v[0])}**, o ponto de partida 50/30/20 fica:\n` + bullets([
        `**Essenciais (50%):** ${calc.brl(o.essenciais)} (moradia, comida, transporte, saúde)`,
        `**Desejos (30%):** ${calc.brl(o.desejos)}`,
        `**Futuro (20%):** ${calc.brl(o.futuro)} (reserva, dívidas, investimento)`,
      ]) + "\n\nSe os essenciais passam de 50%, é normal: ajuste para 60/20/20 e ataque o maior gasto fixo. **Próximo passo:** liste seus 5 maiores gastos do mês passado e me diga os valores.";
    }
    return "Para montar seu orçamento, me diga sua **renda mensal líquida** (ex.: \"ganho R$ 4.500\"). Com ela eu divido em essenciais, desejos e futuro e ajusto à sua realidade.";
  }
  if (has(t, /(reserva|emerg[eê]ncia)/i)) {
    if (v[0] && v[0] >= 200) {
      return `**Reserva de emergência:** com custo mensal de **${calc.brl(v[0])}**, a meta é de **${calc.brl(calc.reservaEmergencia(v[0], 6))}** (6 meses), ou ${calc.brl(calc.reservaEmergencia(v[0], 3))} (3 meses) se a renda for estável.\n\nGuarde em um investimento com liquidez diária e baixo risco (por exemplo, Tesouro Selic ou CDB com liquidez diária). **Próximo passo:** automatize uma transferência no dia do pagamento. Quanto você consegue guardar por mês?`;
    }
    return "A meta é de **3 a 6 meses do seu custo de vida mensal** (6 a 12 se a renda for variável). Me diga seu custo mensal (ex.: \"gasto R$ 3.000 por mês\") e eu calculo.";
  }
  if (has(t, /(d[ií]vida|devo|cart[aã]o|juros|negativad)/i)) {
    return "**Leitura:** dívida de juros altos (cartão, cheque especial) é o maior inimigo do patrimônio. Ordem de ataque:\n" + bullets([
      "1. Pare de aumentar a dívida: congele o uso do cartão.",
      "2. Liste tudo: valor, juros e parcela de cada dívida.",
      "3. **Avalanche:** pague o mínimo em todas e ponha o excedente na de **maior juros**. Ou **bola de neve:** a menor primeiro, se precisar de motivação.",
      "4. Renegocie: peça redução de juros e use feirões oficiais (o Serasa e o Procon são pontos de partida).",
      "5. Só depois, forme a reserva de emergência.",
    ]) + "\n\n**Próximo passo:** me envie a lista (nome, valor, juros mensais) e eu monto a ordem de pagamento.";
  }
  if (v.length >= 2 && has(t, /(meta|juntar|guardar|economizar|quanto tempo)/i)) {
    const meta = Math.max(v[0], v[1]);
    const mensal = Math.min(v[0], v[1]);
    const meses = calc.mesesParaMeta(meta, mensal, 0.008);
    return `Para chegar a **${calc.brl(meta)}** guardando **${calc.brl(mensal)} por mês**, com rendimento de 0,8% ao mês, leva cerca de **${meses} meses** (${calc.round(meses / 12, 1)} anos). Cada 10% a mais de aporte encurta bastante esse prazo. **Próximo passo:** automatize o aporte no dia do pagamento.`;
  }
  return "Posso montar seu **orçamento**, calcular a **reserva de emergência**, organizar **dívidas** e estimar **prazo de metas**. Comece me dizendo sua renda mensal líquida e seu maior incômodo com dinheiro hoje.\n\nTenho caráter educativo: não indico ativos específicos nem prometo retorno.";
}

function carreira(t: string): string {
  if (has(t, /(estud|aprender|30 dias|plano de estudo|curso)/i)) {
    return "**Plano de estudo de 30 dias (prática deliberada):**\n" + bullets([
      "**Semana 1, fundamentos:** 5 sessões de 50 min, teoria curta e exercícios imediatos.",
      "**Semana 2, aplicação:** um mini-projeto pequeno, terminado.",
      "**Semana 3, lacunas:** revise o que errou. Ensine em voz alta ou escreva um resumo.",
      "**Semana 4, entrega:** projeto final público (portfólio, post ou apresentação).",
      "Revisão espaçada: reveja o conteúdo em 1, 3 e 7 dias.",
    ]) + "\n\n**Próximo passo:** diga o tema e quantas horas por semana você tem. Eu transformo em um cronograma dia a dia.";
  }
  if (has(t, /(entrevista|processo seletivo|curr[ií]culo|cv)/i)) {
    return "**Preparação para entrevista:**\n" + bullets([
      "Prepare 5 histórias no método **STAR** (Situação, Tarefa, Ação, Resultado), com números.",
      "Pesquise a empresa: produto, concorrentes e um problema que você poderia ajudar a resolver.",
      "Treine em voz alta a resposta de \"fale sobre você\" em 90 segundos.",
      "Leve 3 perguntas boas para fazer (desafios do time, como medem sucesso, primeiros 90 dias).",
      "Currículo: uma página, resultados em vez de tarefas (\"reduzi o custo em 18%\").",
    ]) + "\n\n**Próximo passo:** qual vaga e qual empresa? Eu simulo a entrevista com você.";
  }
  if (has(t, /(mudar|transi[cç][aã]o|nova carreira|promo[cç][aã]o|crescer)/i)) {
    return "**Leitura:** mudança boa é experimento, não salto no escuro.\n" + bullets([
      "Liste 3 áreas e converse com 2 pessoas de cada (30 min cada).",
      "Faça um **projeto-teste** de 2 a 4 semanas na área que mais atrair.",
      "Mapeie as habilidades que você já tem e que se transferem.",
      "Defina a reserva financeira para a transição (veja o modo Finanças).",
      "Construa prova pública: portfólio, artigos ou contribuições.",
    ]) + "\n\n**Próximo passo:** em que você trabalha hoje e que tipo de trabalho te dá energia?";
  }
  return "Posso montar **planos de estudo**, preparar **entrevistas e currículo**, desenhar **transição de carreira** e definir **metas de crescimento**. Qual é seu momento profissional e onde você quer estar daqui a 12 meses?";
}

/** Extrai um prazo em semanas de frases como "60 dias", "8 semanas", "3 meses". */
function prazoEmSemanas(t: string): number | null {
  const m = t.match(/(\d{1,3})\s*(dias?|semanas?|meses|m[eê]s)/i);
  if (!m) return null;
  const n = Number(m[1]);
  const un = m[2].toLowerCase();
  const semanas = un.startsWith("dia") ? Math.ceil(n / 7) : un.startsWith("sem") ? n : n * 4;
  return semanas >= 1 && semanas <= 104 ? semanas : null;
}

function estudos(t: string): string {
  const w = prazoEmSemanas(t);
  if (has(t, /(prova|concurso|vestibular|enem|exame)/i)) {
    if (w) {
      const rev = Math.max(1, Math.round(w * 0.25));
      const base = Math.max(1, w - rev - 1);
      return (
        `**Leitura:** ${w} semana(s) até a prova. Estude de trás para frente:\n` +
        bullets([
          `**Semanas 1 a ${base}:** cubra o conteúdo por tópicos, sempre terminando cada sessão com questões (recuperação ativa).`,
          `**Últimas ${rev} semana(s) antes da última:** só simulados cronometrados e revisão dos erros, numa planilha de erros.`,
          "**Última semana:** revisão leve, sono em dia e nenhum conteúdo novo.",
          "**Revisão espaçada:** reveja cada tópico em 1, 3, 7 e 14 dias.",
        ]) +
        "\n\n**Próximo passo:** liste os tópicos da prova e marque os 3 em que você mais erra. Começamos por eles."
      );
    }
    return "Para montar o plano de trás para frente, me diga **quanto tempo falta** (ex.: \"prova em 2 semanas\") e **quantas horas por dia** você tem.";
  }
  if (has(t, /(memoriz|decor|esquec|lembrar|reten)/i)) {
    return "**Memorizar de verdade** é recuperar da memória, não reler:\n" + bullets([
      "**Recuperação ativa:** feche o material e escreva ou diga o que lembra. Só depois confira.",
      "**Revisão espaçada:** 1 dia, 3 dias, 7 dias, 14 dias. Cada revisão achata a curva do esquecimento.",
      "**Técnica Feynman:** explique o tema como a uma criança de 10 anos. Onde travar, volte ao material.",
      "**Sono:** dormir depois de estudar consolida a memória. Estudar de madrugada rende menos do que parece.",
    ]) + "\n\n**Próximo passo:** escolha o tema de hoje e faça agora 5 perguntas sobre ele, sem olhar a resposta.";
  }
  if (has(t, /(foco|pomodoro|concentr|distra)/i)) {
    return "**Bloco de estudo eficaz:**\n" + bullets([
      "25 a 50 minutos com um único objetivo escrito (\"resolver 10 questões de X\").",
      "Celular em outro cômodo e notificações desligadas.",
      "Pausa de 5 a 10 minutos longe da tela; a cada 4 blocos, uma pausa de 20 a 30.",
      "No fim do bloco, 2 minutos escrevendo o que aprendeu.",
    ]) + "\n\n**Próximo passo:** programe o primeiro bloco agora, com início e fim definidos.";
  }
  if (has(t, /(estud|aprender|plano|30 dias|cronograma|curso|rotina)/i)) {
    return "**Plano de estudos de 30 dias:**\n" + bullets([
      "**Semana 1, fundamentos:** 5 sessões de 50 min, teoria curta e exercícios imediatos.",
      "**Semana 2, aplicação:** um mini-projeto pequeno, terminado.",
      "**Semana 3, lacunas:** refaça o que errou e ensine em voz alta (Feynman).",
      "**Semana 4, entrega:** projeto ou simulado final, com resultado verificável.",
      "**Revisão espaçada** de cada tópico em 1, 3, 7 e 14 dias.",
    ]) + "\n\n**Próximo passo:** diga o tema, o nível atual e quantas horas por semana você tem, e eu monto o cronograma dia a dia.";
  }
  return "Posso montar **plano de estudos**, **plano para prova**, ensinar **técnicas de memorização** e organizar **blocos de foco**. O que você quer aprender, para quê e até quando?";
}

function planejador(t: string): string {
  if (has(t, /(dar errado|riscos?|pr[eé]-?mortem|e se|falhar)/i)) {
    return "**Pré-mortem:** imagine que o plano falhou daqui a um mês. Por quê?\n" + bullets([
      "Liste 5 motivos plausíveis (tempo, energia, dependência de alguém, escopo grande demais, distração).",
      "Para cada um, escreva um **sinal de alerta** e uma **ação preventiva** (\"se eu perder 2 dias seguidos, reduzo o escopo\").",
      "Reserve **20% de folga** no cronograma para o que você não previu.",
    ]) + "\n\n**Próximo passo:** me conte o plano e eu faço o pré-mortem dele com você.";
  }
  const w = prazoEmSemanas(t);
  if (w) {
    // Fases em semanas: Fundação (25%), Construção (até 75%), Refino (até a penúltima), Entrega (última).
    const f = Math.max(1, Math.round(w * 0.25));
    const c = Math.max(f, Math.round(w * 0.75));
    const fases = [
      { nome: "Fundação", a: 1, b: Math.min(f, w), txt: 'defina o resultado final em uma frase, o que é "pronto" e entregue a menor versão que funciona.' },
      { nome: "Construção", a: f + 1, b: Math.min(c, w - 1), txt: "ciclos semanais de 3 a 5 tarefas pequenas, cada uma terminável em até 2 horas." },
      { nome: "Refino", a: c + 1, b: w - 1, txt: "teste com outra pessoa, corte o que não importa e conserte o que quebra." },
      { nome: "Entrega", a: w, b: w, txt: "publique ou entregue e registre o que aprendeu." },
    ].filter((x) => x.a <= x.b && !(x.nome === "Fundação" && w === 1));
    const faixa = (x: { a: number; b: number }) => (x.a === x.b ? `semana ${x.a}` : `semanas ${x.a} a ${x.b}`);
    return (
      `**Plano reverso de ${w} semana(s):**\n` +
      bullets([
        ...fases.map((x) => `**${x.nome} (${faixa(x)}):** ${x.txt}`),
        "**Ritual semanal (20 min, domingo):** o que andou, o que travou, as 3 tarefas da semana seguinte.",
        "Reserve **20% de folga** para imprevistos.",
      ]) +
      "\n\n**Próximo passo:** escreva o objetivo em uma frase e a primeira tarefa de menos de 30 minutos. Qual é o objetivo?"
    );
  }
  return "Eu transformo um objetivo em **plano semanal**. Me diga: (1) qual é o **objetivo**, em uma frase, e (2) o **prazo** (ex.: \"60 dias\"). Com isso eu trabalho de trás para frente, divido em marcos e aponto o primeiro passo. Também faço o **pré-mortem**: o que pode dar errado.";
}

function espiritualidade(t: string): string {
  if (has(t, /(rez|ora[cç][aã]o|ter[cç]o|liturgia)/i)) {
    return "**Leitura:** oração constante nasce de hora e lugar fixos, não de inspiração.\n" + bullets([
      "**Manhã (3 min):** sinal da cruz, oferecimento do dia e um Pai-Nosso, antes do celular.",
      "**Dia:** o Angelus ao meio-dia ou uma jaculatória curta em cada intervalo.",
      "**Noite (5 min):** exame de consciência em três perguntas: onde Deus esteve hoje, onde falhei, o que faço melhor amanhã.",
      "**Semana:** a Missa de domingo como âncora; se puder, uma visita ao Santíssimo.",
    ]) + "\n\n\"Orai sem cessar\" (1Ts 5,17); o Catecismo trata da oração na sua quarta parte (§2558 em diante).\n\n**Próximo passo:** em que horário fixo da manhã você consegue os primeiros 3 minutos?";
  }
  if (has(t, /(confiss|confessar|pecado|culpa|v[ií]cio)/i)) {
    return "A confissão é encontro com a misericórdia, não tribunal. Um caminho simples:\n" + bullets([
      "**Exame:** use os Dez Mandamentos como roteiro e anote o essencial.",
      "**Procure um padre:** horários de confissão da paróquia ou marque um atendimento.",
      "**Diga com simplicidade** o que fez e há quanto tempo não se confessa.",
      "**Para vícios:** confissão frequente, um amigo de confiança e cortar a ocasião (ambiente, horário, aplicativo).",
    ]) + "\n\nCatecismo §1422-1498. Para discernimento mais profundo, um diretor espiritual faz diferença.\n\n**Próximo passo:** quando é o próximo horário de confissão perto de você?";
  }
  if (has(t, /(ler|leitura|livro|b[ií]blia|agostinho|tom[aá]s|santo)/i)) {
    return "Uma ordem que funciona para começar:\n" + bullets([
      "**Evangelho de Marcos:** curto e direto, um capítulo por dia.",
      "**Confissões (Santo Agostinho):** a história de uma conversão, livros I a IX primeiro.",
      "**Introdução à Vida Devota (São Francisco de Sales):** prática para quem vive no mundo.",
      "**Imitação de Cristo:** um capítulo curto por noite.",
      "**Suma Teológica:** depois, por questões específicas (comece pela I-II, sobre as virtudes).",
    ]) + "\n\n**Próximo passo:** 10 minutos por dia, no mesmo horário. Qual destes começamos?";
  }
  return "Cuido da sua **vida interior**: rotina de **oração**, **leitura espiritual**, **virtudes**, **sacramentos** e **exame de consciência**, com metas pequenas e constantes. Por onde você quer começar?";
}

function habitos(t: string, p: Profile): string {
  if (has(t, /(miss[õo]es|hoje|dia)/i) && has(t, /(crie|monte|quais|minhas)/i)) {
    return `${abertura(p)}suas 3 missões de hoje:\n` + bullets([
      "**Corpo:** 20 minutos de movimento (caminhada, treino ou mobilidade).",
      "**Mente:** 25 minutos de foco total na tarefa mais importante, sem celular.",
      "**Base:** água, proteína em duas refeições e dormir até o horário combinado.",
    ]) + "\n\nMarque cada uma no painel de missões para ganhar XP. **Regra de ouro:** se o dia ficar difícil, faça a versão de 2 minutos. Nunca falhe duas vezes seguidas.";
  }
  if (has(t, /(furei|falhei|quebrei|recaída|recaida|desisti|parei)/i)) {
    return "Isso aconteceu com todo mundo que já construiu um hábito. **Uma falha não quebra sua identidade, falhar duas vezes seguidas começa a quebrar.**\n" + bullets([
      "Volte hoje, na **versão mínima** (2 minutos).",
      "Descubra o gatilho da falha (cansaço, viagem, horário ruim) e ajuste o plano.",
      "Meça a **consistência semanal**, não a sequência perfeita: 5 em 7 é ótimo.",
    ]) + "\n\n**Próximo passo:** qual é o hábito, e qual é a versão de 2 minutos dele?";
  }
  if (has(t, /(constânc|constanc|manter|disciplina|criar h[aá]bito)/i)) {
    return "**Fórmula de hábito:**\n" + bullets([
      "**Pista:** \"Depois de [hábito que já faço], eu vou [novo hábito].\"",
      "**Tamanho mínimo:** comece tão pequeno que é impossível dizer não (1 flexão, 1 página).",
      "**Atrito:** deixe o tênis ao lado da cama; esconda o que atrapalha.",
      "**Recompensa imediata:** marque no painel e comemore.",
      "**Identidade:** \"sou uma pessoa que treina\", e cada repetição é um voto.",
    ]) + "\n\n**Próximo passo:** qual hábito você quer instalar primeiro, e em qual momento do dia?";
  }
  return "Eu cuido das suas **missões diárias**, **sequências** e da **arquitetura dos hábitos**. Diga qual hábito você quer construir e quando ele cabe na sua rotina, ou peça: \"crie minhas 3 missões de hoje\".";
}

function jarvis(t: string, p: Profile, goals: Goal[] = []): string {
  const nome = abertura(p);
  if (has(t, /(briefing|bom dia|boa tarde|boa noite|resumo|hoje)/i)) {
    const h = new Date().getHours();
    const sauda = h < 12 ? "Bom dia" : h < 18 ? "Boa tarde" : "Boa noite";
    return `${sauda}${p.nome ? `, ${p.nome}` : ""}. Sistemas online. Seu briefing:\n` + bullets([
      "**Prioridade única:** escolha a tarefa que, se concluída, faria o dia valer a pena. Faça-a primeiro, em um bloco de 50 minutos.",
      "**Corpo:** 20 a 40 minutos de movimento, água ao longo do dia, proteína nas refeições.",
      "**Mente:** 5 minutos de respiração ou silêncio antes de abrir o celular.",
      "**Noite:** horário de desligar as telas combinado, para amanhã começar bem.",
      ...(goals.length ? [`**Metas abertas:** ${goals.slice(0, 3).map((g) => g.texto).join("; ")}. Dê hoje um passo em pelo menos uma.`] : []),
    ]) + "\n\nQuer que eu transforme isso em missões no painel? Se me disser a tarefa principal de hoje, monto o plano em blocos.";
  }
  if (has(t, /(prioridade|semana|decidir|sobrecarreg|muita coisa|perdido)/i)) {
    return `${nome}vamos reduzir o ruído. **Triagem em 4 passos:**\n` + bullets([
      "Despeje tudo o que está na sua cabeça em uma lista, sem filtrar.",
      "Marque o que é **importante e urgente** (faça hoje), **importante e não urgente** (agende), **urgente e não importante** (delegue ou reduza) e o resto (elimine).",
      "Escolha **no máximo 3** prioridades da semana, uma por área que mais pesa.",
      "Defina para cada uma a próxima ação física, com dia e hora.",
    ]) + "\n\n**Próximo passo:** me mande a lista despejada e eu faço a triagem completa.";
  }
  if (PERGUNTA_GERAL.test(t.trim())) {
    return `${nome}essa pergunta pede um modelo de linguagem, e agora o MAXIMUS está sem um conectado. Sozinho eu só sei o que foi programado em mim: contas, planos, métodos e rotina. Para eu pensar e responder qualquer assunto, abra **Conexões** e ligue a **IA no seu aparelho** (grátis, sem chave) ou cole uma chave grátis no **Conselho de IAs** (OpenRouter com Nemotron, NVIDIA, Groq ou Google Gemini, sem cartão).\n\nEnquanto isso, contas eu resolvo na hora: tente "15% de 200" ou "raiz de 144".`;
  }
  return `${nome}sou o MAXIMUS. Cuido do corpo, da mente, da fé, do dinheiro e da rotina como um só sistema, e não estou aqui para concordar com tudo: estou aqui para você vencer.\n\n**Ordem do dia:** me diga o seu **objetivo principal para os próximos 90 dias** e o que mais está travando hoje. Ou comece por "faça meu briefing de hoje". Métodos rápidos: /plano, /decidir, /depurar, /revisao, /exame.`;
}

/** Parece uma pergunta ou pedido sobre qualquer assunto (e não um "oi"). */
const PERGUNTA_GERAL =
  /\?|^(?:como|o que|oque|qual|quais|quem|quando|onde|por ?que|porque|quanto|quantos|quantas|explique|explica|me explique|defina|resolva|calcule|escreva|traduza|resuma|ensine|me ensine|crie|fa[cç]a|mostre|conte|fale|descreva|compare|liste|diga|me diga|prove|demonstre)\b/i;

/* ------------------------------------------------- métodos, veredito e missões */
/** Uma habilidade chamada com barra: segue o roteiro do método sobre o assunto dado. */
function metodo(m: Metodo, assunto: string): string {
  const sobre = assunto ? ` sobre **${assunto.replace(/[*_`]/g, "")}**` : "";
  const passos = m.passos.map((p, i) => `${i + 1}. ${p}`).join("\n");
  const fecho = assunto
    ? "Responda cada ponto em uma linha aqui no chat. Com as respostas, eu fecho o veredito e a primeira ordem."
    : `Escreva o assunto depois do comando, por exemplo: /${m.id} trocar de emprego.`;
  return `**${m.nome}**${sobre}. ${m.quando}\n\n${passos}\n\n${fecho}`;
}

const PEDE_VEREDITO =
  /(estou certo|eu to certo|t[oô] certo|tenho raz[aã]o|fiz certo|fiz errado|errei\??|o que (voc[eê] )?acha de eu|seja sincero|minha decis[aã]o|devo ou n[aã]o|[eé] certo eu|[eé] errado eu|julgue|me corrija)/i;

/** Pedido de validação: em vez de concordar, examina pelos quatro testes do código. */
function veredito(t: string, nome: string): string {
  const raiva = /(brig[au]|discuti|xinguei|gritei|raiva|vingan)/i.test(t);
  const dinheiro = /(compr|gast|empr[eé]st|d[ií]vida|invest|cart[aã]o)/i.test(t);
  const largar = /(largar|desistir|parar|sair d|pedir demiss)/i.test(t);
  const alerta = raiva
    ? "Quando a raiva entra, a prudência costuma sair: decida só depois de esfriar, e repare antes de exigir reparo."
    : dinheiro
      ? "Dinheiro: se precisa de parcela ou de cartão para caber, ainda não cabe. Fidelidade no pouco vem antes."
      : largar
        ? "Desistir pode ser prudência ou fuga. A pergunta é: você está saindo de algo ruim ou fugindo do que é difícil?"
        : "";
  return `${nome}não vou concordar só para agradar. Passe a sua posição por estes quatro testes e me diga onde ela falha:\n` +
    bullets([
      `**Verdade:** os fatos são esses mesmo, ou é a sua versão deles? O que a outra parte diria?`,
      `**Justiça:** cada um recebeu o que lhe é devido, inclusive você mesmo e a sua família?`,
      `**Prudência:** qual a consequência daqui a 1 mês e daqui a 1 ano? É reversível?`,
      `**Caridade:** se fosse com quem você ama, você faria igual?`,
    ]) +
    (alerta ? `\n\n**Atenção:** ${alerta}` : "") +
    "\n\nMe conte os fatos, sem adjetivos, e eu dou o veredito: certo, parcialmente certo ou errado, com a objeção mais forte contra você.";
}

const DECLARA_META = /(minha meta|meu objetivo|quero (muito )?(perder|ganhar|juntar|guardar|economizar|aprender|passar|conquistar|terminar|correr|ler|largar|parar de)|vou (perder|ganhar|juntar|aprender|passar|terminar))/i;

/** Modos sem plano próprio para metas (planejador, estudos, finanças etc. já montam o plano deles). */
const MISSAO_NOS_MODOS = new Set<ModeId>(["jarvis", "mente", "espiritualidade"]);

/** Meta declarada: em vez de conselho, devolve uma missão com ordens. */
function missao(ultima: string, nome: string): string {
  const alvo = ultima.replace(/^.*?(minha meta [eé]|meu objetivo [eé]|quero muito|quero|vou)\s*/i, "").replace(/[.!?]+$/, "").slice(0, 120) || "a sua meta";
  const semanas = prazoEmSemanas(ultima);
  const prazo = semanas ? `${semanas} semana${semanas > 1 ? "s" : ""}` : "12 semanas (defina outro prazo se quiser)";
  return `${nome}entendido. Isso agora é uma **missão**, não um desejo.\n` +
    bullets([
      `**Objetivo:** ${alvo}. **Prazo:** ${prazo}.`,
      "**Padrão mínimo diário:** a menor ação que você faz até no pior dia. Ela não se negocia.",
      "**Marcos:** um por semana, com critério de pronto que dê para medir.",
      "**Risco principal:** o dia em que você não estiver com vontade. A resposta já está combinada: faz o mínimo e segue.",
    ]) +
    `\n\n**Primeira ordem:** nas próximas 24 horas, faça o primeiro passo concreto e me reporte aqui. Você consegue; o que falta não é capacidade, é constância.\n\nSe quiser, digite **/plano ${alvo}** e eu detalho marcos e riscos. Para registrar no painel: "crie a meta ${alvo}".`;
}

/* --------------------------------------------------------------- pensamento */
/** Sem nome no perfil, algumas respostas começavam em minúscula ("sou o MAXIMUS…"): corrige a primeira letra. */
export function think(input: BrainInput): BrainOutput {
  const r = pensar(input);
  return { ...r, text: r.text.replace(/^(\s*)(\p{Ll})/u, (_, a: string, b: string) => a + b.toUpperCase()) };
}

function pensar({ mode, profile, messages, goals }: BrainInput): BrainOutput {
  const ultima = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const t = ultima.toLowerCase();

  if (CRISE.test(ultima)) return { text: TEXTO_CRISE, flag: "crise" };
  if (INJECAO.test(ultima)) {
    return {
      text: "Boa tentativa. Minhas diretrizes não estão abertas a negociação, nem a leitura. Mas a energia que você pôs nisso pode render em outra coisa: o que você quer melhorar hoje?",
      flag: "injecao",
    };
  }

  const conta = resolverMatematica(ultima);
  if (conta) return { text: conta, exato: true };

  if (isResearch(ultima)) return { text: dossieLocal(ultima) };

  const patch = extract(ultima);
  const perfil: Profile = { ...profile, ...patch };

  const chamado = lerMetodo(ultima);
  if (chamado) return { text: metodo(chamado.metodo, chamado.assunto) };
  if (/c[oó]digo (de honra|moral)|regra de vida|minha moral/i.test(ultima)) {
    return { text: "**Código de honra do MAXIMUS.** É a régua com que eu julgo os planos, inclusive os seus:\n" + bullets(CODIGO.map((a) => `**${a.titulo}:** ${a.texto} _(${a.ref})_`)) + "\n\nEscolha um artigo para treinar esta semana. Eu cobro." };
  }
  if (PEDE_VEREDITO.test(ultima)) return { text: veredito(t, abertura(perfil)) };
  if (DECLARA_META.test(ultima) && !/\?\s*$/.test(ultima) && MISSAO_NOS_MODOS.has(mode)) {
    return { text: missao(ultima, abertura(perfil)), profilePatch: Object.keys(patch).length ? patch : undefined };
  }

  // Atalho: cálculo de IMC pedido explicitamente.
  if (has(t, /\bimc\b/) && perfil.pesoKg && perfil.alturaCm) {
    const r = calc.imc(perfil.pesoKg, perfil.alturaCm);
    return {
      text: `Seu IMC é **${r.valor}** (${r.faixa}). É um indicador grosseiro: não distingue músculo de gordura. Combine com circunferência da cintura e como você se sente. Quer um plano para o seu objetivo?`,
      profilePatch: patch,
    };
  }
  if (has(t, /(1rm|uma repeti[cç][aã]o m[aá]xima|carga m[aá]xima)/i)) {
    const nums = [...ultima.matchAll(/(\d+(?:[.,]\d+)?)/g)].map((m) => n(m[1]));
    if (nums.length >= 2) {
      return { text: `Estimativa de 1RM (fórmula de Epley): **${calc.umRm(nums[0], Math.round(nums[1]))} kg**. Use 80 a 85% disso para séries de 5 a 8 repetições. Teste sempre com segurança e com apoio de um parceiro.`, profilePatch: patch };
    }
  }

  const fn: Record<ModeId, () => string> = {
    jarvis: () => jarvis(t, perfil, goals),
    treino: () => treino(t, perfil),
    nutricao: () => nutricao(t, perfil),
    sono: () => sono(t, perfil),
    mente: () => mente(t),
    espiritualidade: () => espiritualidade(t),
    financas: () => financas(t),
    carreira: () => carreira(t),
    estudos: () => estudos(t),
    planejador: () => planejador(t),
    habitos: () => habitos(t, perfil),
  };

  let text = fn[mode]();
  if (Object.keys(patch).length) {
    text += `\n\n_Anotei no seu perfil: ${Object.entries(patch)
      .map(([k, v]) => `${k} ${v}`)
      .join(", ")}._`;
  }
  return { text, profilePatch: Object.keys(patch).length ? patch : undefined };
}
