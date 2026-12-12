import type { Curso } from "./aula";

/**
 * Aulas de nível universitário (primeiros anos de graduação em exatas e computação).
 * Cada passo traz: a explicação falada, os pontos e fórmulas do quadro (linhas que começam com "ƒ " são fórmulas),
 * um exemplo resolvido passo a passo e uma pergunta de verificação. Todas as contas foram conferidas à mão.
 */
export const CURSOS_UNI: Curso[] = [
  /* ------------------------------------------------------------------ CÁLCULO */
  {
    id: "calculo",
    titulo: "Cálculo I: limites, derivadas e integrais",
    resumo: "Do limite ao Teorema Fundamental, com demonstrações curtas e exemplos resolvidos como numa lista de exercícios.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["calculo", "limite", "limites", "derivada", "derivadas", "integral", "integrais", "matematica", "faculdade", "universidade", "engenharia", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "A ideia de limite",
        fala: "O cálculo nasce de uma pergunta aparentemente simples: o que acontece com uma função quando a variável se aproxima de um ponto, sem necessariamente chegar nele?",
        explicacao: [
          "Veja a função f de x igual a x ao quadrado menos um, dividida por x menos um. Em x igual a um ela não está definida, porque daria zero sobre zero. Mas se você calcular para x igual a 0,9, 0,99, 0,999, vai obter 1,9, 1,99, 1,999. Os valores se aproximam de dois. É isso que escrevemos como limite de f de x, quando x tende a um, igual a dois.",
          "Formalmente, dizemos que o limite é L quando, para todo épsilon positivo, existe um delta positivo tal que, se a distância de x até a é menor que delta, e x é diferente de a, então a distância de f de x até L é menor que épsilon. Em palavras: você escolhe a precisão que quiser, e eu garanto que ela é atingida desde que x esteja perto o bastante.",
          "Na prática, o limite quase nunca é calculado pela definição. Usamos propriedades: o limite da soma é a soma dos limites, o do produto é o produto dos limites, e o do quociente é o quociente, desde que o denominador não tenda a zero. Quando aparece zero sobre zero, é uma indeterminação: o trabalho é fatorar, racionalizar ou simplificar até ela desaparecer.",
        ],
        quadro: [
          "ƒ lim (x→a) f(x) = L",
          "Definição: ∀ε>0 ∃δ>0 : 0 < |x − a| < δ ⇒ |f(x) − L| < ε",
          "Soma, produto e quociente: o limite passa para dentro (quociente: denominador ≠ 0).",
          "0/0 é indeterminação: fatore, racionalize ou simplifique.",
          "O limite não depende do valor de f em a, só do que acontece perto de a.",
        ],
        exemplo: {
          enunciado: "Calcule lim (x→1) (x² − 1)/(x − 1).",
          resolucao: [
            "Substituir x = 1 dá 0/0: indeterminação. Vamos fatorar.",
            "x² − 1 = (x − 1)(x + 1), uma diferença de quadrados.",
            "Para x ≠ 1 podemos cancelar (x − 1): a expressão é igual a x + 1.",
            "Agora o limite é direto: lim (x→1) (x + 1) = 2.",
          ],
        },
        pergunta: { texto: "Quanto vale lim (x→3) (x² − 9)/(x − 3)?", opcoes: ["0", "6", "Não existe", "9"], certa: 1, porque: "x² − 9 = (x − 3)(x + 3). Cancelando x − 3 sobra x + 3, que tende a 6. O zero sobre zero era só aparência." },
      },
      {
        titulo: "Limites notáveis e continuidade",
        fala: "Alguns limites não cedem à álgebra. Para eles precisamos de resultados clássicos, e o mais importante envolve o seno.",
        explicacao: [
          "Uma função é contínua em a quando três coisas valem: f está definida em a, o limite em a existe, e os dois são iguais. Informalmente, você consegue desenhar o gráfico sem tirar o lápis do papel. Polinômios, seno, cosseno e exponencial são contínuas em toda a reta, e é por isso que, para elas, calcular o limite é só substituir.",
          "O limite fundamental trigonométrico diz que seno de x sobre x tende a um quando x tende a zero. A ideia da prova é geométrica: no círculo unitário, o arco, o seno e a tangente estão ensanduichados, e o teorema do confronto, também chamado de sanduíche, força o quociente a valer um.",
          "Esse resultado é a chave para derivar o seno mais adiante. Também vale lembrar o limite do cosseno de x menos um sobre x, que tende a zero, e o limite de um mais um sobre n, elevado a n, que tende ao número e, aproximadamente 2,718.",
        ],
        quadro: [
          "Contínua em a: f(a) existe, lim f(x) existe e lim f(x) = f(a).",
          "ƒ lim (x→0) sen x / x = 1",
          "ƒ lim (x→0) (1 − cos x) / x = 0",
          "ƒ lim (n→∞) (1 + 1/n)ⁿ = e ≈ 2,718",
          "Teorema do confronto: g ≤ f ≤ h e lim g = lim h = L ⇒ lim f = L.",
        ],
        exemplo: {
          enunciado: "Calcule lim (x→0) sen(3x)/x.",
          resolucao: [
            "Queremos usar sen(u)/u → 1, mas o denominador é x, não 3x.",
            "Multiplique e divida por 3: sen(3x)/x = 3 · sen(3x)/(3x).",
            "Com u = 3x, quando x → 0 também u → 0, e sen(u)/u → 1.",
            "Logo o limite vale 3 · 1 = 3.",
          ],
        },
        pergunta: { texto: "Qual é o valor de lim (x→0) sen(5x)/(2x)?", opcoes: ["5/2", "2/5", "1", "0"], certa: 0, porque: "sen(5x)/(2x) = (5/2) · sen(5x)/(5x). O último fator tende a 1, então o limite é 5/2." },
      },
      {
        titulo: "A derivada como limite",
        fala: "A derivada responde a uma pergunta física: com que velocidade a grandeza está variando neste exato instante?",
        explicacao: [
          "Se uma partícula está na posição s de t, a velocidade média entre t e t mais h é a variação da posição dividida por h. Para obter a velocidade instantânea, deixamos h tender a zero. Esse limite é a derivada. Geometricamente, é a inclinação da reta tangente ao gráfico no ponto.",
          "Pela definição, a derivada de f em a é o limite, quando h tende a zero, de f de a mais h menos f de a, dividido por h. Quando esse limite existe, dizemos que f é derivável em a, e isso implica que f é contínua ali. A recíproca é falsa: o módulo de x é contínuo em zero, mas tem uma quina e não é derivável.",
          "Calculando pela definição, a derivada de x ao quadrado é dois x; a de x ao cubo é três x ao quadrado; e, em geral, a de x elevado a n é n vezes x elevado a n menos um. Esse é o padrão que você vai usar o semestre inteiro.",
        ],
        quadro: [
          "ƒ f′(a) = lim (h→0) [f(a + h) − f(a)] / h",
          "Interpretação: inclinação da tangente / taxa de variação instantânea.",
          "Derivável em a ⇒ contínua em a (a volta é falsa: |x| em 0).",
          "ƒ (xⁿ)′ = n·xⁿ⁻¹    (sen x)′ = cos x    (eˣ)′ = eˣ    (ln x)′ = 1/x",
          "Reta tangente em a: y = f(a) + f′(a)(x − a).",
        ],
        grafico: { titulo: "f(x) = x² e a tangente em x = 3", curvas: [{ expr: "x^2", rotulo: "f(x) = x²" }, { expr: "6x-9", rotulo: "tangente: y = 6x − 9" }], x: [0, 5], y: [-2, 16] },
        exemplo: {
          enunciado: "Para f(x) = x², ache f′(x) pela definição e a reta tangente em x = 3.",
          resolucao: [
            "[f(x + h) − f(x)]/h = [(x + h)² − x²]/h = (2xh + h²)/h = 2x + h.",
            "Quando h → 0, sobra f′(x) = 2x.",
            "Em x = 3: f(3) = 9 e f′(3) = 6.",
            "Reta tangente: y = 9 + 6(x − 3) = 6x − 9.",
          ],
        },
        pergunta: { texto: "Qual é a inclinação da reta tangente a y = x³ no ponto x = 2?", opcoes: ["6", "8", "12", "3"], certa: 2, porque: "(x³)′ = 3x². Em x = 2 isso dá 3 · 4 = 12." },
      },
      {
        titulo: "Regras de derivação e regra da cadeia",
        fala: "Ninguém deriva pela definição o tempo todo. As regras de derivação transformam o cálculo em uma técnica quase mecânica.",
        explicacao: [
          "A derivada é linear: a derivada de uma soma é a soma das derivadas, e constantes saem para fora. Para o produto, a regra é a derivada do primeiro vezes o segundo, mais o primeiro vezes a derivada do segundo. Para o quociente, é a derivada do numerador vezes o denominador, menos o numerador vezes a derivada do denominador, tudo sobre o denominador ao quadrado.",
          "A regra mais poderosa é a da cadeia, para funções compostas. Se y é f de g de x, então a derivada é f linha calculada em g de x, vezes g linha de x. Pense em engrenagens: se a primeira gira três vezes mais rápido que a segunda e a segunda dois vezes mais rápido que a terceira, a primeira gira seis vezes mais rápido que a terceira. As taxas se multiplicam.",
          "O erro mais comum na prova é esquecer o fator interno. Derivar seno de x ao quadrado como cosseno de x ao quadrado está incompleto: falta multiplicar pela derivada de dentro, que é dois x.",
        ],
        quadro: [
          "ƒ (u·v)′ = u′v + uv′",
          "ƒ (u/v)′ = (u′v − uv′) / v²",
          "ƒ [f(g(x))]′ = f′(g(x)) · g′(x)",
          "ƒ (e^{g})′ = g′·e^{g}      (sen g)′ = g′·cos g",
          "Erro clássico: esquecer o fator g′(x) da regra da cadeia.",
        ],
        exemplo: {
          enunciado: "Derive h(x) = x²·sen(x) e k(x) = sen(x²).",
          resolucao: [
            "h é produto, com u = x² e v = sen x. Então h′ = 2x·sen x + x²·cos x.",
            "k é composta: externa sen(u), interna u = x².",
            "k′ = cos(x²) · (x²)′ = cos(x²) · 2x.",
            "Compare: derivar o produto e a composta são regras diferentes, e a leitura da expressão decide qual usar.",
          ],
        },
        pergunta: { texto: "Qual é a derivada de e^(3x)?", opcoes: ["e^(3x)", "3·e^(3x)", "3x·e^(3x−1)", "e^3"], certa: 1, porque: "Cadeia: externa e^u tem derivada e^u; interna u = 3x tem derivada 3. O resultado é 3·e^(3x)." },
      },
      {
        titulo: "Máximos, mínimos e otimização",
        fala: "Agora a recompensa prática: usar a derivada para encontrar o melhor valor possível de uma grandeza.",
        explicacao: [
          "Se uma função derivável tem um máximo ou mínimo local num ponto interior, a derivada ali é zero. Esses pontos se chamam críticos. A recíproca é falsa: x ao cubo tem derivada zero em zero e não tem máximo nem mínimo. Por isso precisamos classificar o ponto.",
          "O teste da segunda derivada faz isso: se a derivada primeira é zero e a segunda é negativa, a curva está virada para baixo, então é um máximo local. Se a segunda é positiva, é um mínimo local. Se a segunda é zero, o teste é inconclusivo e você analisa o sinal da primeira derivada ao redor do ponto.",
          "Em problemas de otimização, o roteiro é sempre o mesmo: desenhe, nomeie as variáveis, escreva a grandeza a otimizar, use a restrição para ficar com uma variável só, derive, iguale a zero, classifique e verifique os extremos do domínio.",
        ],
        quadro: [
          "Ponto crítico: f′(c) = 0 (ou f′ não existe).",
          "ƒ f′(c) = 0 e f″(c) < 0 ⇒ máximo local",
          "ƒ f′(c) = 0 e f″(c) > 0 ⇒ mínimo local",
          "Roteiro: variáveis → função objetivo → restrição → derivar → classificar → checar bordas.",
        ],
        exemplo: {
          enunciado: "Com 100 m de cerca, qual o retângulo de maior área?",
          resolucao: [
            "Lados x e y: perímetro 2x + 2y = 100, logo y = 50 − x.",
            "Área A(x) = x(50 − x) = 50x − x², com 0 < x < 50.",
            "A′(x) = 50 − 2x = 0 ⇒ x = 25, e então y = 25.",
            "A″(x) = −2 < 0, portanto é um máximo. A área máxima é 25 · 25 = 625 m². O melhor retângulo é um quadrado.",
          ],
        },
        pergunta: { texto: "Em f(x) = x³ − 3x, o ponto x = −1 é…", opcoes: ["Mínimo local", "Máximo local", "Ponto sem classificação possível", "Não é ponto crítico"], certa: 1, porque: "f′ = 3x² − 3 = 0 em x = ±1. f″ = 6x, que vale −6 em x = −1. Negativa: máximo local." },
      },
      {
        titulo: "Integral e o Teorema Fundamental",
        fala: "Fechamos o ciclo: somar infinitas contribuições minúsculas é, no fundo, o oposto de derivar.",
        explicacao: [
          "A integral definida de f entre a e b é o limite das somas de Riemann: divida o intervalo em pedaços, aproxime cada pedaço por um retângulo de altura f e largura pequena, some, e deixe a largura tender a zero. Para f positiva, é a área sob a curva.",
          "O Teorema Fundamental do Cálculo diz que calcular essa soma infinita não exige somar nada. Se F é uma primitiva de f, isto é, F linha igual a f, então a integral de a até b de f é F de b menos F de a. Derivar e integrar são operações inversas, e essa é talvez a ideia mais importante do curso.",
          "Daí o procedimento: achar uma primitiva, avaliar nas extremidades e subtrair. A constante de integração desaparece na subtração. Para potências, a primitiva de x elevado a n é x elevado a n mais um, dividido por n mais um, com n diferente de menos um.",
        ],
        quadro: [
          "ƒ ∫ₐᵇ f(x) dx = lim Σ f(xᵢ)Δx  (soma de Riemann)",
          "ƒ F′ = f  ⇒  ∫ₐᵇ f(x) dx = F(b) − F(a)",
          "ƒ ∫ xⁿ dx = xⁿ⁺¹/(n+1) + C   (n ≠ −1)",
          "∫ sen x dx = −cos x + C      ∫ eˣ dx = eˣ + C",
          "Derivar e integrar são operações inversas.",
        ],
        exemplo: {
          enunciado: "Calcule ∫₀³ x² dx.",
          resolucao: [
            "Uma primitiva de x² é F(x) = x³/3.",
            "Pelo TFC: F(3) − F(0) = 27/3 − 0.",
            "O resultado é 9: a área sob a parábola entre 0 e 3.",
            "Sanidade: o quadrado de lado 3 tem área 9, e a parábola ocupa 1/3 do retângulo 3 × 9 = 27. Confere.",
          ],
        },
        pergunta: { texto: "Quanto vale ∫₀^π sen x dx?", opcoes: ["0", "1", "2", "π"], certa: 2, porque: "Primitiva: −cos x. Então −cos π − (−cos 0) = 1 + 1 = 2." },
      },
    ],
  },

  /* ----------------------------------------------------------- ÁLGEBRA LINEAR */
  {
    id: "algebra-linear",
    titulo: "Álgebra Linear: vetores, matrizes e autovalores",
    resumo: "Produto escalar, matrizes como transformações, sistemas, determinante e autovalores, com intuição geométrica.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["algebra", "linear", "matriz", "matrizes", "vetor", "vetores", "determinante", "autovalor", "autovalores", "sistema", "sistemas", "faculdade", "universidade", "engenharia", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "Vetores e produto escalar",
        fala: "Um vetor é uma lista de números com um significado geométrico: direção, sentido e comprimento. É a base de quase tudo em ciência de dados, gráficos e física.",
        explicacao: [
          "Em R três, um vetor é uma tripla de coordenadas. A soma é coordenada a coordenada, e multiplicar por um escalar estica ou encolhe o vetor. O comprimento, ou norma, vem do teorema de Pitágoras: a raiz da soma dos quadrados das coordenadas.",
          "O produto escalar multiplica coordenada a coordenada e soma. Ele tem uma segunda leitura geométrica: é o produto das normas pelo cosseno do ângulo entre os vetores. Daí sai uma consequência valiosa: dois vetores são ortogonais exatamente quando o produto escalar é zero.",
          "Isolando o cosseno, você calcula ângulos entre quaisquer vetores, em qualquer dimensão. É assim que sistemas de recomendação medem a semelhança entre dois usuários: o cosseno entre seus vetores de preferências.",
        ],
        quadro: [
          "ƒ ‖u‖ = √(u₁² + u₂² + u₃²)",
          "ƒ u · v = u₁v₁ + u₂v₂ + u₃v₃ = ‖u‖‖v‖ cos θ",
          "ƒ cos θ = (u · v) / (‖u‖‖v‖)",
          "u ⊥ v  ⇔  u · v = 0",
          "Desigualdade de Cauchy–Schwarz: |u · v| ≤ ‖u‖‖v‖.",
        ],
        exemplo: {
          enunciado: "Ache o ângulo entre u = (1, 2, 2) e v = (2, 0, 1).",
          resolucao: [
            "u · v = 1·2 + 2·0 + 2·1 = 4.",
            "‖u‖ = √(1 + 4 + 4) = 3 e ‖v‖ = √(4 + 0 + 1) = √5.",
            "cos θ = 4 / (3√5) ≈ 4 / 6,708 ≈ 0,596.",
            "θ = arccos(0,596) ≈ 53,4°.",
          ],
        },
        pergunta: { texto: "Os vetores (2, −1, 3) e (1, 5, 1) são…", opcoes: ["Paralelos", "Ortogonais", "Iguais em norma", "Nenhuma das anteriores"], certa: 1, porque: "Produto escalar: 2·1 + (−1)·5 + 3·1 = 2 − 5 + 3 = 0. Produto escalar nulo significa ortogonais." },
      },
      {
        titulo: "Matrizes como transformações",
        fala: "Esqueça a ideia de matriz como tabela. Uma matriz é uma máquina que recebe um vetor e devolve outro: ela transforma o espaço.",
        explicacao: [
          "Multiplicar uma matriz por um vetor combina as colunas da matriz, usando as coordenadas do vetor como pesos. A primeira coluna diz para onde vai o primeiro vetor da base, a segunda coluna diz para onde vai o segundo, e assim por diante. Girar, refletir, esticar e projetar são todas multiplicações por matrizes.",
          "A multiplicação de duas matrizes corresponde a compor duas transformações: primeiro uma, depois a outra. Por isso a multiplicação de matrizes é associativa, mas em geral não é comutativa. Girar e depois esticar não dá o mesmo que esticar e depois girar.",
          "Na prática, o elemento na linha i e coluna j do produto é o produto escalar da linha i da primeira matriz pela coluna j da segunda. Só dá para multiplicar quando o número de colunas da primeira é igual ao número de linhas da segunda.",
        ],
        quadro: [
          "A·x = x₁·(col 1) + x₂·(col 2) + …",
          "ƒ (AB)ᵢⱼ = (linha i de A) · (coluna j de B)",
          "A(m×n) · B(n×p) = C(m×p)",
          "AB ≠ BA em geral. (AB)ᵀ = BᵀAᵀ.",
          "Composição de transformações = produto de matrizes.",
        ],
        exemplo: {
          enunciado: "Calcule AB e BA para A = [[1, 2], [3, 4]] e B = [[0, 1], [1, 0]].",
          resolucao: [
            "AB: linha 1 de A com colunas de B → (1·0 + 2·1, 1·1 + 2·0) = (2, 1).",
            "Linha 2: (3·0 + 4·1, 3·1 + 4·0) = (4, 3). Logo AB = [[2, 1], [4, 3]] (colunas de A trocadas).",
            "BA: linha 1 de B com colunas de A → (0·1 + 1·3, 0·2 + 1·4) = (3, 4).",
            "Linha 2: (1·1, 1·2) = (1, 2). Logo BA = [[3, 4], [1, 2]] (linhas de A trocadas). AB ≠ BA.",
          ],
        },
        pergunta: { texto: "A é 2×3 e B é 3×4. Qual afirmação é verdadeira?", opcoes: ["AB existe e é 2×4", "AB existe e é 3×3", "BA existe e é 4×2", "Nenhum dos produtos existe"], certa: 0, porque: "Colunas de A (3) = linhas de B (3), então AB existe e tem 2 linhas e 4 colunas. BA não existe: 4 colunas contra 2 linhas." },
      },
      {
        titulo: "Sistemas lineares e eliminação de Gauss",
        fala: "Resolver sistemas de equações é o problema que originou a álgebra linear, e o método de Gauss continua sendo o algoritmo central.",
        explicacao: [
          "Um sistema linear pode ser escrito como A x igual a b. A eliminação de Gauss usa três operações elementares: trocar duas equações de lugar, multiplicar uma equação por um número diferente de zero e somar a uma equação um múltiplo de outra. Nenhuma delas altera o conjunto de soluções.",
          "O objetivo é chegar a uma forma escalonada, em que cada equação tem uma incógnita a menos que a anterior, e então resolver de baixo para cima. O número de linhas não nulas depois do escalonamento é o posto da matriz.",
          "Quanto às soluções, há exatamente três casos: nenhuma, quando aparece uma equação impossível como zero igual a um; uma única, quando o posto é igual ao número de incógnitas; ou infinitas, quando sobram variáveis livres. Geometricamente, retas ou planos que não se cruzam, que se cruzam em um ponto, ou que compartilham uma reta inteira.",
        ],
        quadro: [
          "ƒ A·x = b",
          "Operações: trocar linhas · multiplicar por c ≠ 0 · somar múltiplo de outra linha.",
          "Posto = nº de linhas não nulas na forma escalonada.",
          "Sem solução: 0 = 1 · Única: posto = nº de incógnitas · Infinitas: variáveis livres.",
        ],
        exemplo: {
          enunciado: "Resolva: x + y + z = 6; 2x − y + z = 3; x + 2y − z = 2.",
          resolucao: [
            "Somando as duas primeiras: 3x + 2z = 9. Somando a segunda e a terceira: 3x + y = 5, logo y = 5 − 3x.",
            "Na primeira: x + (5 − 3x) + z = 6, logo z = 1 + 2x.",
            "Em 3x + 2z = 9: 3x + 2 + 4x = 9, então x = 1. Daí y = 2 e z = 3.",
            "Verificação na terceira: 1 + 4 − 3 = 2. ✓ Solução única: (1, 2, 3).",
          ],
        },
        pergunta: { texto: "O sistema x + y = 2 e 2x + 2y = 5 tem…", opcoes: ["Uma solução", "Infinitas soluções", "Nenhuma solução", "Duas soluções"], certa: 2, porque: "Multiplicando a primeira por 2 obtemos 2x + 2y = 4, que contradiz 2x + 2y = 5. São retas paralelas distintas: sem solução." },
      },
      {
        titulo: "Determinante e inversa",
        fala: "O determinante é um único número que resume se a transformação preserva ou colapsa o espaço, e quanto ela muda as áreas.",
        explicacao: [
          "Em duas dimensões, o determinante é o fator pelo qual a transformação multiplica as áreas, com sinal negativo se a orientação for invertida. Se for zero, o plano é esmagado numa reta ou num ponto, e nenhuma informação consegue ser recuperada: a matriz não tem inversa.",
          "Para uma matriz dois por dois com entradas a, b, c, d, o determinante é a d menos b c. Quando é diferente de zero, a inversa existe e é dada trocando a com d, trocando o sinal de b e c, e dividindo tudo pelo determinante.",
          "Propriedades que caem em prova: o determinante do produto é o produto dos determinantes; transpor não muda o determinante; trocar duas linhas inverte o sinal; e uma matriz é invertível se e somente se o determinante é diferente de zero.",
        ],
        quadro: [
          "ƒ det [[a, b], [c, d]] = ad − bc",
          "ƒ A⁻¹ = (1/det A) · [[d, −b], [−c, a]]",
          "A invertível ⇔ det A ≠ 0 ⇔ A·x = b tem solução única.",
          "det(AB) = det A · det B  ·  det Aᵀ = det A",
          "|det A| = fator de mudança de área (ou volume).",
        ],
        exemplo: {
          enunciado: "Ache a inversa de A = [[2, 1], [5, 3]].",
          resolucao: [
            "det A = 2·3 − 1·5 = 1 ≠ 0, então A é invertível.",
            "Troque a e d, mude o sinal de b e c: [[3, −1], [−5, 2]].",
            "Divida pelo determinante (1): A⁻¹ = [[3, −1], [−5, 2]].",
            "Teste: A·A⁻¹ = [[2·3 + 1·(−5), 2·(−1) + 1·2], [5·3 + 3·(−5), 5·(−1) + 3·2]] = [[1, 0], [0, 1]]. ✓",
          ],
        },
        pergunta: { texto: "Para que valor de k a matriz [[1, 2], [3, k]] NÃO é invertível?", opcoes: ["k = 2", "k = 3", "k = 6", "k = 0"], certa: 2, porque: "det = 1·k − 2·3 = k − 6. É zero quando k = 6, e então a matriz não tem inversa." },
      },
      {
        titulo: "Autovalores e autovetores",
        fala: "Dentro de cada transformação existem direções especiais que ela apenas estica ou encolhe, sem girar. Elas revelam a estrutura profunda da matriz.",
        explicacao: [
          "Um autovetor de A é um vetor não nulo que, ao ser transformado por A, continua na mesma reta: A v é igual a lambda v. O número lambda é o autovalor, o fator de esticamento ao longo daquela direção.",
          "Para achar os autovalores, reescrevemos como A menos lambda I, vezes v, igual a zero. Esse sistema tem solução não nula somente se a matriz A menos lambda I não for invertível, ou seja, se seu determinante for zero. Isso dá o polinômio característico, e suas raízes são os autovalores.",
          "Dois fatos úteis para conferir contas: a soma dos autovalores é o traço da matriz, a soma da diagonal, e o produto dos autovalores é o determinante. Autovalores aparecem no Google PageRank, em vibrações de estruturas, em mecânica quântica e na análise de componentes principais.",
        ],
        quadro: [
          "ƒ A·v = λ·v   (v ≠ 0)",
          "ƒ det(A − λI) = 0   (polinômio característico)",
          "Soma dos autovalores = traço de A.",
          "Produto dos autovalores = det A.",
          "Aplicações: PageRank, PCA, vibrações, estabilidade de sistemas.",
        ],
        exemplo: {
          enunciado: "Ache os autovalores e autovetores de A = [[2, 1], [1, 2]].",
          resolucao: [
            "det(A − λI) = (2 − λ)² − 1 = λ² − 4λ + 3 = (λ − 1)(λ − 3). Então λ = 1 e λ = 3.",
            "Para λ = 3: (A − 3I)v = 0 dá −x + y = 0, ou seja, v = (1, 1). Teste: A(1, 1) = (3, 3). ✓",
            "Para λ = 1: x + y = 0, ou seja, v = (1, −1). Teste: A(1, −1) = (1, −1). ✓",
            "Conferência: traço = 4 = 1 + 3, e determinante = 3 = 1 · 3.",
          ],
        },
        pergunta: { texto: "Uma matriz 2×2 tem traço 7 e determinante 10. Seus autovalores são…", opcoes: ["1 e 6", "2 e 5", "3 e 4", "−2 e −5"], certa: 1, porque: "Soma = 7 e produto = 10 levam a λ² − 7λ + 10 = 0, com raízes 2 e 5." },
      },
    ],
  },

  /* ------------------------------------------------------ PROBABILIDADE */
  {
    id: "probabilidade",
    titulo: "Probabilidade e Estatística: do acaso à inferência",
    resumo: "Eventos, condicional, Bayes, esperança, variância e a distribuição normal, com exemplos numéricos conferidos.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["probabilidade", "estatistica", "bayes", "esperanca", "variancia", "normal", "aleatoria", "dados", "faculdade", "universidade", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "Espaço amostral e eventos",
        fala: "Probabilidade é a linguagem matemática da incerteza. Tudo começa por listar, sem ambiguidade, o que pode acontecer.",
        explicacao: [
          "O espaço amostral é o conjunto de todos os resultados possíveis de um experimento. Um evento é um subconjunto desse espaço. Quando todos os resultados são igualmente prováveis, a probabilidade de um evento é a razão entre os casos favoráveis e os casos possíveis.",
          "Os axiomas de Kolmogorov resumem tudo: probabilidades são números entre zero e um, o espaço inteiro tem probabilidade um, e para eventos que não podem ocorrer juntos a probabilidade da união é a soma. Dessas três regras saem todas as outras, como a do complementar: a probabilidade de não ocorrer A é um menos a de A.",
          "Para eventos que podem ocorrer juntos, somar as duas probabilidades conta duas vezes a interseção. A regra correta é a da inclusão e exclusão: P de A ou B é P de A mais P de B menos P de A e B.",
        ],
        quadro: [
          "Ω = espaço amostral · evento = subconjunto de Ω",
          "ƒ P(A) = casos favoráveis / casos possíveis  (resultados equiprováveis)",
          "ƒ P(Aᶜ) = 1 − P(A)",
          "ƒ P(A ∪ B) = P(A) + P(B) − P(A ∩ B)",
          "0 ≤ P ≤ 1 · P(Ω) = 1",
        ],
        exemplo: {
          enunciado: "Lançando um dado justo, qual a probabilidade de sair múltiplo de 2 ou de 3?",
          resolucao: [
            "A = {2, 4, 6} → P(A) = 3/6. B = {3, 6} → P(B) = 2/6.",
            "A ∩ B = {6} → P(A ∩ B) = 1/6.",
            "P(A ∪ B) = 3/6 + 2/6 − 1/6 = 4/6 = 2/3.",
            "Conferência listando: {2, 3, 4, 6} são 4 casos em 6. ✓",
          ],
        },
        pergunta: { texto: "P(A) = 0,5, P(B) = 0,4 e P(A ∩ B) = 0,2. Quanto vale P(A ∪ B)?", opcoes: ["0,9", "0,7", "0,2", "0,1"], certa: 1, porque: "0,5 + 0,4 − 0,2 = 0,7. Sem subtrair a interseção, ela seria contada duas vezes." },
      },
      {
        titulo: "Probabilidade condicional e independência",
        fala: "Informação muda probabilidade. A probabilidade condicional mede o quanto a chance de um evento muda quando sabemos que outro ocorreu.",
        explicacao: [
          "A probabilidade de A dado B é a probabilidade da interseção dividida pela de B. Intuitivamente, restringimos o universo ao evento B, que passa a ser o novo espaço amostral, e perguntamos qual fração dele também está em A.",
          "Rearranjando, obtemos a regra do produto: a probabilidade de A e B é a de B vezes a de A dado B. É a ferramenta para sequências de acontecimentos, como retiradas sem reposição, em que cada passo muda as condições do seguinte.",
          "Dois eventos são independentes quando saber de um não altera a probabilidade do outro, o que equivale a dizer que a probabilidade da interseção é o produto das probabilidades. Cuidado: independente não é o mesmo que mutuamente exclusivo. Eventos exclusivos de probabilidade positiva são fortemente dependentes, porque se um ocorre, o outro com certeza não ocorre.",
        ],
        quadro: [
          "ƒ P(A | B) = P(A ∩ B) / P(B)",
          "ƒ P(A ∩ B) = P(B) · P(A | B)",
          "Independentes: P(A ∩ B) = P(A) · P(B)  ⇔  P(A | B) = P(A).",
          "Independente ≠ mutuamente exclusivo.",
        ],
        exemplo: {
          enunciado: "Uma urna tem 5 bolas vermelhas e 3 azuis. Sem reposição, qual a probabilidade de sortear duas vermelhas?",
          resolucao: [
            "Primeira vermelha: P = 5/8.",
            "Dado que saiu vermelha, restam 4 vermelhas em 7 bolas: P(2ª vermelha | 1ª vermelha) = 4/7.",
            "Regra do produto: 5/8 · 4/7 = 20/56.",
            "Simplificando: 5/14 ≈ 0,357, cerca de 35,7%.",
          ],
        },
        pergunta: { texto: "Duas moedas justas são lançadas. Sabendo que pelo menos uma deu cara, qual a probabilidade de ambas darem cara?", opcoes: ["1/2", "1/4", "1/3", "2/3"], certa: 2, porque: "Com ‘pelo menos uma cara’ restam {CC, CK, KC}: 3 casos equiprováveis. Só um é CC, então 1/3. Muita gente responde 1/2, e é o erro clássico." },
      },
      {
        titulo: "Teorema de Bayes",
        fala: "O teorema de Bayes ensina a atualizar crenças com evidências. É o princípio por trás de filtros de spam, diagnósticos médicos e boa parte do aprendizado de máquina.",
        explicacao: [
          "Muitas vezes conhecemos a probabilidade do resultado dada a causa, como a chance de um exame dar positivo dado que a pessoa tem a doença, e queremos o inverso: a chance de ter a doença dado que o exame deu positivo. Bayes faz essa inversão.",
          "A fórmula é a probabilidade de A dado B igual à de B dado A, vezes a probabilidade a priori de A, dividida pela probabilidade total de B. O denominador é calculado pela lei da probabilidade total, somando as formas pelas quais B pode acontecer.",
          "O resultado frequentemente contradiz a intuição. Um exame muito bom aplicado a uma condição rara produz, na maioria dos positivos, falsos alarmes. Ignorar a prevalência, a probabilidade a priori, é chamado de negligência da taxa base, e é um dos erros de raciocínio mais bem documentados.",
        ],
        quadro: [
          "ƒ P(A | B) = P(B | A) · P(A) / P(B)",
          "ƒ P(B) = P(B | A)P(A) + P(B | Aᶜ)P(Aᶜ)   (prob. total)",
          "A priori: P(A) · Verossimilhança: P(B | A) · A posteriori: P(A | B).",
          "Negligência da taxa base: ignorar P(A) leva a conclusões absurdas.",
        ],
        exemplo: {
          enunciado: "Uma doença atinge 1% da população. O exame acerta 90% dos doentes (sensibilidade) e dá 5% de falsos positivos. Dado um exame positivo, qual a chance de estar doente?",
          resolucao: [
            "P(D) = 0,01; P(+ | D) = 0,90; P(+ | saudável) = 0,05.",
            "P(+) = 0,90·0,01 + 0,05·0,99 = 0,009 + 0,0495 = 0,0585.",
            "P(D | +) = 0,009 / 0,0585 ≈ 0,154.",
            "Apenas cerca de 15% dos positivos estão doentes: a doença é rara, então os falsos positivos dominam.",
          ],
        },
        pergunta: { texto: "No exemplo, o que aumentaria mais a chance de um positivo indicar doença?", opcoes: ["Reduzir os falsos positivos", "Pedir o exame duas vezes ao dia", "Nada altera isso", "Aumentar o número de pessoas"], certa: 0, porque: "Com menos falsos positivos, o denominador P(+) diminui e a fração P(D | +) sobe. Repetir o teste de forma independente também ajuda, mas a opção citada não descreve isso." },
      },
      {
        titulo: "Variáveis aleatórias, esperança e variância",
        fala: "Uma variável aleatória transforma resultados do acaso em números. Duas medidas resumem seu comportamento: onde ela se centra e quanto ela se espalha.",
        explicacao: [
          "A esperança de uma variável discreta é a média dos valores ponderada pelas probabilidades. Não é o valor que você espera ver numa única realização: o valor esperado de um dado, 3,5, nem sequer é uma face possível. É o valor médio no longo prazo.",
          "A variância mede a dispersão: é a esperança do quadrado do desvio em relação à média, e tem uma forma de cálculo prática: a esperança do quadrado menos o quadrado da esperança. O desvio padrão é a raiz da variância e volta à unidade original da variável.",
          "A esperança é linear, mesmo sem independência: a esperança da soma é a soma das esperanças. Já a variância da soma só é a soma das variâncias quando as variáveis são independentes. Essa assimetria é cobrada com frequência.",
        ],
        quadro: [
          "ƒ E[X] = Σ xᵢ · P(X = xᵢ)",
          "ƒ Var(X) = E[X²] − (E[X])²",
          "ƒ DP(X) = √Var(X)",
          "E[aX + b] = a·E[X] + b · Var(aX + b) = a²·Var(X)",
          "Var(X + Y) = Var X + Var Y só se X e Y são independentes.",
        ],
        exemplo: {
          enunciado: "Calcule E[X] e Var(X) para uma face X de dado justo.",
          resolucao: [
            "E[X] = (1 + 2 + 3 + 4 + 5 + 6)/6 = 21/6 = 3,5.",
            "E[X²] = (1 + 4 + 9 + 16 + 25 + 36)/6 = 91/6 ≈ 15,167.",
            "Var(X) = 91/6 − (3,5)² = 15,167 − 12,25 = 35/12 ≈ 2,917.",
            "Desvio padrão ≈ √2,917 ≈ 1,71.",
          ],
        },
        pergunta: { texto: "Se Var(X) = 4, quanto vale Var(3X + 2)?", opcoes: ["12", "14", "36", "38"], certa: 2, porque: "Constantes somadas não mudam a variância e o fator multiplicativo sai ao quadrado: 3² · 4 = 36." },
      },
      {
        titulo: "Distribuição normal e inferência",
        fala: "A distribuição normal aparece em toda parte, e há uma razão profunda para isso: o Teorema Central do Limite.",
        explicacao: [
          "A normal tem forma de sino, determinada por dois parâmetros: a média, que localiza o centro, e o desvio padrão, que controla a largura. A regra empírica diz que cerca de 68% dos valores ficam a um desvio da média, 95% a dois desvios e 99,7% a três.",
          "Para trabalhar com qualquer normal, padronizamos: subtraímos a média e dividimos pelo desvio padrão, obtendo o escore z, que mede quantos desvios o valor está da média. Aí consultamos a tabela da normal padrão.",
          "O Teorema Central do Limite afirma que a média de muitas observações independentes, com variância finita, tem distribuição aproximadamente normal, qualquer que seja a distribuição original. É a base dos intervalos de confiança e testes de hipótese: o que importa é o comportamento da média amostral, e o erro padrão dela encolhe com a raiz de n.",
        ],
        quadro: [
          "ƒ X ~ N(μ, σ²)     z = (x − μ) / σ",
          "Regra 68–95–99,7: μ±1σ, μ±2σ, μ±3σ.",
          "ƒ Erro padrão da média = σ / √n",
          "TCL: a média amostral é ≈ normal para n grande.",
          "Intervalo de confiança ≈ média ± 1,96 · σ/√n (95%).",
        ],
        exemplo: {
          enunciado: "Notas de uma prova seguem N(70, 10²). Qual a fração acima de 90?",
          resolucao: [
            "Padronize: z = (90 − 70)/10 = 2.",
            "Pela regra empírica, 95% ficam entre z = −2 e 2, então 5% ficam fora, 2,5% em cada cauda.",
            "Tabela da normal padrão: P(Z > 2) ≈ 0,0228.",
            "Aproximadamente 2,3% dos alunos passam de 90.",
          ],
        },
        pergunta: { texto: "Ao quadruplicar o tamanho da amostra, o erro padrão da média…", opcoes: ["Cai pela metade", "Cai para um quarto", "Dobra", "Não muda"], certa: 0, porque: "Erro padrão = σ/√n. Com 4n no lugar de n, √(4n) = 2√n, e o erro cai à metade." },
      },
    ],
  },

  /* ---------------------------------------------------------- ALGORITMOS */
  {
    id: "algoritmos",
    titulo: "Algoritmos e Estruturas de Dados",
    resumo: "Complexidade, divisão e conquista, tabelas hash, grafos e programação dinâmica, como num curso de Ciência da Computação.",
    modo: "carreira",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["algoritmo", "algoritmos", "estrutura", "estruturas", "dados", "complexidade", "grafo", "grafos", "programacao", "computacao", "ordenacao", "faculdade", "universidade", "usp", "ciencia"],
    fontes: [],
    passos: [
      {
        titulo: "Complexidade e notação O",
        fala: "Um bom algoritmo se distingue de um ruim não pelo tempo no seu computador hoje, mas pela forma como o custo cresce quando o problema cresce.",
        explicacao: [
          "Medir segundos depende da máquina, da linguagem e da sorte. Por isso contamos operações elementares como função do tamanho n da entrada e olhamos apenas o comportamento assintótico, quando n é grande. Constantes e termos menores desaparecem: três n ao quadrado mais cem n mais sete é da ordem de n ao quadrado.",
          "A notação O grande limita o crescimento por cima. As classes que você precisa reconhecer de cabeça, da mais barata à mais cara, são: constante, logarítmica, linear, n log n, quadrática, cúbica e exponencial. A diferença entre elas é abismal: para um milhão de elementos, log n é cerca de vinte, n é um milhão, e n ao quadrado é um trilhão.",
          "Também importa o caso considerado: pior caso, que é a garantia, caso médio, que depende de uma hipótese sobre as entradas, e melhor caso, quase sempre irrelevante. Quando dizemos que um algoritmo é O de f de n sem qualificar, normalmente falamos do pior caso.",
        ],
        quadro: [
          "ƒ f(n) = O(g(n))  ⇔  ∃c, n₀ : f(n) ≤ c·g(n) para todo n ≥ n₀",
          "O(1) < O(log n) < O(n) < O(n log n) < O(n²) < O(n³) < O(2ⁿ)",
          "Descarte constantes e termos de ordem menor.",
          "Pior caso = garantia · caso médio = depende da distribuição.",
        ],
        exemplo: {
          enunciado: "Compare busca linear e busca binária em n = 1.000.000 de elementos ordenados.",
          resolucao: [
            "Busca linear: no pior caso, 1.000.000 de comparações → O(n).",
            "Busca binária: cada comparação descarta metade do intervalo.",
            "Número de passos: ⌈log₂ 1.000.000⌉ = ⌈19,93⌉ = 20.",
            "Resultado: 20 comparações contra 1.000.000. Se n dobra, a binária faz apenas 1 passo a mais.",
          ],
        },
        pergunta: { texto: "Qual é a classe de 5n² + 100n + 3?", opcoes: ["O(n)", "O(n²)", "O(100n)", "O(2ⁿ)"], certa: 1, porque: "Para n grande, o termo quadrático domina. Descartamos a constante 5 e os termos menores: O(n²)." },
      },
      {
        titulo: "Divisão e conquista e recorrências",
        fala: "Dividir o problema em partes menores, resolver cada uma e combinar: essa estratégia está por trás dos algoritmos de ordenação mais eficientes.",
        explicacao: [
          "O merge sort divide a lista ao meio, ordena cada metade recursivamente e depois intercala as duas metades já ordenadas. A intercalação percorre as duas listas uma vez, com custo linear.",
          "Isso leva à recorrência T de n igual a duas vezes T de n sobre dois, mais n. Há log base dois de n níveis de recursão, e em cada nível o trabalho total de intercalação é n. Portanto T de n é da ordem de n log n. O Teorema Mestre generaliza esse raciocínio para recorrências do tipo a T de n sobre b mais f de n.",
          "Compare com a ordenação por inserção ou por seleção, que é quadrática. Para um milhão de elementos, a diferença é de cerca de vinte milhões de operações contra um trilhão. Existe ainda um limite inferior: nenhum algoritmo de ordenação baseado em comparações faz melhor que n log n no pior caso.",
        ],
        quadro: [
          "ƒ T(n) = 2·T(n/2) + n  ⇒  T(n) = O(n log n)",
          "Níveis: log₂ n · Trabalho por nível: n.",
          "Merge sort: estável, O(n log n) sempre, usa O(n) de memória extra.",
          "Quicksort: O(n log n) médio, O(n²) no pior caso.",
          "Limite inferior (comparações): Ω(n log n).",
        ],
        exemplo: {
          enunciado: "Quantas operações o merge sort faz, em ordem de grandeza, para n = 8?",
          resolucao: [
            "8 elementos → 4 + 4 → 2 + 2 + 2 + 2 → 1 ×8: são log₂ 8 = 3 níveis de divisão.",
            "Em cada nível, a intercalação toca todos os 8 elementos: trabalho ≈ 8.",
            "Total ≈ 8 · 3 = 24 operações, contra 8² = 64 de um algoritmo quadrático.",
            "Para n = 1.000.000: ≈ 20.000.000 contra 1.000.000.000.000.",
          ],
        },
        pergunta: { texto: "Na recorrência T(n) = 2T(n/2) + n, por que o resultado é n log n?", opcoes: ["Porque há n níveis de trabalho 1", "Porque há log n níveis, cada um com trabalho total n", "Porque a recursão é exponencial", "Porque a intercalação é constante"], certa: 1, porque: "Cada nível divide os tamanhos pela metade, resultando em log₂ n níveis. Em cada um, a soma dos trabalhos é n. Logo n · log n." },
      },
      {
        titulo: "Pilhas, filas e tabelas hash",
        fala: "A escolha da estrutura de dados é, muitas vezes, a decisão que determina a eficiência do programa inteiro.",
        explicacao: [
          "A pilha segue a regra do último a entrar, primeiro a sair. Ela serve para desfazer ações, avaliar expressões e é o que o computador usa para controlar chamadas de função. A fila segue a ordem de chegada, primeiro a entrar, primeiro a sair, e organiza tarefas pendentes e buscas em largura. Ambas oferecem inserção e remoção em tempo constante.",
          "A tabela hash resolve o problema de buscar por chave em tempo médio constante. Uma função hash transforma a chave em um índice de um vetor. Como chaves diferentes podem cair no mesmo índice, o que se chama colisão, é preciso tratá-las, por exemplo com listas encadeadas em cada posição.",
          "O fator de carga, razão entre elementos e posições, controla o desempenho: mantido baixo, as listas são curtas e as operações são O de um em média. Quando fica alto, a tabela é redimensionada. O pior caso, com todas as chaves colidindo, é linear, e é por isso que a função hash precisa distribuir bem.",
        ],
        quadro: [
          "Pilha (LIFO): push, pop → O(1).",
          "Fila (FIFO): enqueue, dequeue → O(1).",
          "ƒ índice = hash(chave) mod m",
          "Colisão: encadeamento ou endereçamento aberto.",
          "Hash: busca/inserção O(1) médio, O(n) pior caso. Fator de carga α = n/m.",
        ],
        exemplo: {
          enunciado: "Verifique se os parênteses de “(a + [b − c] ) )” estão balanceados usando pilha.",
          resolucao: [
            "Percorra a expressão. Ao ver ( ou [, empilhe; ao ver ) ou ], desempilhe e confira se combina.",
            "( empilha → [ empilha → ] desempilha [ ✓ → ) desempilha ( ✓. A pilha fica vazia.",
            "O segundo ) chega com a pilha vazia: não há abertura para fechar.",
            "Conclusão: não balanceada. Custo total O(n), uma passada.",
          ],
        },
        pergunta: { texto: "Qual estrutura é a mais adequada para desfazer (Ctrl+Z) as ações de um editor?", opcoes: ["Fila", "Pilha", "Tabela hash", "Vetor ordenado"], certa: 1, porque: "A ação mais recente deve ser desfeita primeiro: último a entrar, primeiro a sair. Isso é uma pilha." },
      },
      {
        titulo: "Grafos e busca em largura",
        fala: "Redes sociais, mapas, dependências de software: tudo isso são grafos. Modelar bem o problema como grafo costuma resolvê-lo pela metade.",
        explicacao: [
          "Um grafo é um conjunto de vértices e um conjunto de arestas que ligam pares de vértices. As arestas podem ter direção e peso. Há duas representações clássicas: a matriz de adjacência, que ocupa espaço proporcional a V ao quadrado, e a lista de adjacência, que ocupa V mais E e é melhor para grafos esparsos.",
          "A busca em largura, BFS, explora o grafo em camadas: primeiro os vizinhos do vértice inicial, depois os vizinhos dos vizinhos, e assim por diante, usando uma fila. Ela visita cada vértice e cada aresta uma vez, em tempo O de V mais E.",
          "A propriedade mais valiosa da BFS é que, em grafos sem pesos, a camada em que um vértice é descoberto é exatamente a menor distância, contada em arestas, até ele. Para grafos com pesos positivos usamos o algoritmo de Dijkstra, que troca a fila por uma fila de prioridade.",
        ],
        quadro: [
          "G = (V, E) · direcionado ou não · com ou sem pesos.",
          "Lista de adjacência: espaço O(V + E) · Matriz: O(V²).",
          "ƒ BFS: fila + marcação de visitados → tempo O(V + E)",
          "BFS em grafo sem pesos ⇒ menor caminho em nº de arestas.",
          "Pesos positivos ⇒ Dijkstra: O((V + E) log V) com heap.",
        ],
        exemplo: {
          enunciado: "Grafo: A–B, A–C, B–D, C–D, D–E. Menor caminho de A até E, por BFS.",
          resolucao: [
            "Camada 0: A. Fila = [A].",
            "Camada 1: vizinhos de A → B, C (distância 1).",
            "Camada 2: vizinhos de B e C → D, descoberto uma vez (distância 2).",
            "Camada 3: vizinho de D → E (distância 3). Caminho: A → B → D → E (ou via C): 3 arestas.",
          ],
        },
        pergunta: { texto: "Qual é a complexidade da BFS com lista de adjacência?", opcoes: ["O(V)", "O(V + E)", "O(V²) sempre", "O(E²)"], certa: 1, porque: "Cada vértice entra e sai da fila uma vez, e cada aresta é examinada uma vez (ou duas, em grafos não direcionados): O(V + E)." },
      },
      {
        titulo: "Programação dinâmica",
        fala: "Programação dinâmica é a arte de não resolver o mesmo subproblema duas vezes. Ela transforma tempo exponencial em polinomial.",
        explicacao: [
          "Considere calcular o n-ésimo número de Fibonacci pela definição recursiva. A função chama a si mesma duas vezes, e as mesmas chamadas se repetem aos milhares: o custo cresce de forma exponencial. Para n igual a quarenta, são mais de trezentos milhões de chamadas.",
          "A solução é guardar os resultados já calculados. Isso pode ser feito de cima para baixo, com memoização, mantendo um dicionário de respostas, ou de baixo para cima, preenchendo uma tabela em ordem. Com isso cada subproblema é resolvido uma única vez, e o custo cai para O de n.",
          "Para reconhecer um problema de programação dinâmica, procure duas propriedades: subestrutura ótima, em que a solução ótima é composta de soluções ótimas de subproblemas, e sobreposição de subproblemas, em que os mesmos subproblemas reaparecem. Mochila, maior subsequência comum e distância de edição são exemplos clássicos.",
        ],
        quadro: [
          "Subestrutura ótima + subproblemas sobrepostos.",
          "ƒ F(n) = F(n−1) + F(n−2),  F(0)=0, F(1)=1",
          "Recursão ingênua: O(2ⁿ) · Memoização / tabela: O(n).",
          "Receita: definir estado → recorrência → casos base → ordem de cálculo.",
          "Clássicos: mochila, LCS, distância de edição, caminho mínimo.",
        ],
        exemplo: {
          enunciado: "De quantas maneiras se sobe uma escada de 5 degraus, dando passos de 1 ou 2?",
          resolucao: [
            "Estado: f(n) = número de maneiras de chegar ao degrau n.",
            "Recorrência: o último passo veio do degrau n−1 ou do n−2, então f(n) = f(n−1) + f(n−2).",
            "Casos base: f(1) = 1, f(2) = 2. Então f(3) = 3, f(4) = 5 e f(5) = 8.",
            "São 8 maneiras, calculadas em 5 passos, sem repetir nenhum subproblema.",
          ],
        },
        pergunta: { texto: "O que a memoização faz na recursão de Fibonacci?", opcoes: ["Troca a recursão por um laço, sem guardar nada", "Guarda resultados já calculados para não recalcular", "Aumenta a profundidade da pilha", "Elimina os casos base"], certa: 1, porque: "Armazenar F(k) depois do primeiro cálculo evita as chamadas repetidas e reduz o custo de exponencial para linear." },
      },
    ],
  },

  /* ----------------------------------------------------------- MECÂNICA */
  {
    id: "mecanica",
    titulo: "Física I: mecânica clássica",
    resumo: "Cinemática, leis de Newton, trabalho e energia, momento e colisões, e movimento circular, com unidades conferidas.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["fisica", "mecanica", "newton", "cinematica", "energia", "forca", "movimento", "colisao", "trabalho", "faculdade", "universidade", "engenharia", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "Cinemática: descrever o movimento",
        fala: "Antes de perguntar por que as coisas se movem, precisamos descrever como elas se movem. Isso é cinemática.",
        explicacao: [
          "A velocidade é a taxa de variação da posição, e a aceleração é a taxa de variação da velocidade. Em palavras de cálculo, a velocidade é a derivada da posição e a aceleração, a derivada da velocidade. Por isso, quando a aceleração é constante, a integração leva a fórmulas simples.",
          "No movimento uniformemente variado, a velocidade final é a inicial mais a aceleração vezes o tempo, e o deslocamento é a velocidade inicial vezes o tempo mais a aceleração vezes o tempo ao quadrado, sobre dois. Eliminando o tempo, obtemos a equação de Torricelli, que relaciona velocidades e deslocamento diretamente.",
          "Uma disciplina que evita erros: sempre escolha um eixo e um sentido positivo, e use os sinais de acordo. E confira as unidades: se a aceleração está em metros por segundo ao quadrado e o tempo em segundos, o deslocamento sai em metros.",
        ],
        quadro: [
          "ƒ v = v₀ + a·t",
          "ƒ Δs = v₀·t + ½·a·t²",
          "ƒ v² = v₀² + 2·a·Δs   (Torricelli)",
          "v = ds/dt · a = dv/dt  (a constante nas fórmulas acima).",
          "Escolha o eixo, o sentido positivo e cuide dos sinais.",
        ],
        exemplo: {
          enunciado: "Um carro parte do repouso e atinge 20 m/s em 5 s, com aceleração constante. Qual a aceleração e a distância percorrida?",
          resolucao: [
            "v = v₀ + at → 20 = 0 + a·5 → a = 4 m/s².",
            "Δs = ½·a·t² = ½ · 4 · 25 = 50 m.",
            "Conferência por Torricelli: v² = 2aΔs → 400 = 2·4·50 = 400. ✓",
            "Resposta: a = 4 m/s² e Δs = 50 m.",
          ],
        },
        pergunta: { texto: "Um objeto parte do repouso com a = 2 m/s². Que distância percorre em 6 s?", opcoes: ["12 m", "24 m", "36 m", "72 m"], certa: 2, porque: "Δs = ½·a·t² = ½·2·36 = 36 m." },
      },
      {
        titulo: "As leis de Newton",
        fala: "As três leis de Newton, de 1687, explicam o movimento de bolas, carros e planetas com a mesma estrutura.",
        explicacao: [
          "A primeira lei, a da inércia, diz que sem força resultante um corpo mantém sua velocidade: repouso continua repouso e movimento retilíneo uniforme continua uniforme. A segunda diz como a força resultante muda o movimento: a soma vetorial das forças é a massa vezes a aceleração. A terceira afirma que forças vêm em pares: se A empurra B, B empurra A com a mesma intensidade e sentido oposto, em corpos diferentes.",
          "O método para problemas é universal. Isole o corpo, desenhe todas as forças que atuam sobre ele, e só sobre ele, escolha eixos, escreva a segunda lei para cada eixo e resolva. O diagrama de corpo livre é a etapa que decide a prova.",
          "Duas armadilhas frequentes: ação e reação nunca se anulam, porque atuam em corpos distintos; e a força peso é a massa vezes g, enquanto a normal não é, em geral, igual ao peso, depende da situação.",
        ],
        quadro: [
          "1ª: Σ F = 0  ⇒  v constante (inércia).",
          "ƒ Σ F = m · a",
          "3ª: F(A→B) = − F(B→A), em corpos diferentes.",
          "Peso: P = m·g (g ≈ 9,8 m/s²) · Atrito cinético: f = μ·N.",
          "Método: diagrama de corpo livre → eixos → ΣF = ma → resolver.",
        ],
        exemplo: {
          enunciado: "Um bloco de 10 kg é puxado por uma força horizontal de 50 N sobre um piso com atrito de 20 N. Qual a aceleração?",
          resolucao: [
            "Eixo horizontal: força aplicada 50 N para a direita, atrito 20 N para a esquerda.",
            "Força resultante: 50 − 20 = 30 N.",
            "Segunda lei: a = ΣF / m = 30 / 10 = 3 m/s².",
            "Unidades: N / kg = m/s². ✓",
          ],
        },
        pergunta: { texto: "Um livro está em repouso sobre uma mesa. A força normal e o peso são um par ação–reação?", opcoes: ["Sim, têm mesma intensidade e sentidos opostos", "Não: atuam no mesmo corpo", "Sim, pela terceira lei", "Só se a mesa for lisa"], certa: 1, porque: "Pares de ação e reação atuam em corpos diferentes. Peso e normal atuam ambos no livro. Eles se anulam pela primeira lei, não pela terceira." },
      },
      {
        titulo: "Trabalho e energia",
        fala: "Energia é a grandeza mais útil da física: ela permite resolver problemas complicados sem acompanhar o movimento instante a instante.",
        explicacao: [
          "O trabalho de uma força constante é a força vezes o deslocamento vezes o cosseno do ângulo entre eles. Uma força perpendicular ao movimento não realiza trabalho. O teorema do trabalho e energia cinética diz que o trabalho da força resultante é igual à variação da energia cinética, meio m v ao quadrado.",
          "Para forças conservativas, como o peso e a força elástica, existe uma energia potencial, e a soma da cinética com a potencial, a energia mecânica, permanece constante. Em uma queda livre, a energia potencial gravitacional, m g h, se converte em cinética.",
          "O atrito dissipa energia mecânica em calor, então a energia mecânica diminui, embora a energia total do universo se conserve. Resolver por energia é quase sempre mais rápido do que por força quando só importam velocidades e alturas, e não o tempo.",
        ],
        quadro: [
          "ƒ W = F·d·cos θ",
          "ƒ W_res = ΔE_c = ½mv² − ½mv₀²",
          "ƒ E_p = m·g·h        E_el = ½·k·x²",
          "Conservativas: E_mec = E_c + E_p = constante.",
          "Potência: P = W/Δt (watt = J/s).",
        ],
        exemplo: {
          enunciado: "Um objeto de 2 kg cai de 5 m de altura a partir do repouso. Qual a velocidade ao chegar ao solo? (g = 9,8 m/s², sem resistência do ar)",
          resolucao: [
            "Energia mecânica se conserva: m·g·h = ½·m·v².",
            "A massa cancela: v = √(2·g·h) = √(2 · 9,8 · 5) = √98.",
            "v ≈ 9,9 m/s.",
            "Energia cinética final: ½ · 2 · 98 = 98 J = energia potencial inicial 2 · 9,8 · 5 = 98 J. ✓",
          ],
        },
        pergunta: { texto: "Quanta energia cinética tem um corpo de 4 kg a 3 m/s?", opcoes: ["6 J", "12 J", "18 J", "36 J"], certa: 2, porque: "E_c = ½mv² = ½ · 4 · 9 = 18 J." },
      },
      {
        titulo: "Momento linear e colisões",
        fala: "Quando dois corpos interagem, a energia pode se transformar, mas o momento linear total se conserva. É a ferramenta dos acidentes, dos foguetes e das partículas.",
        explicacao: [
          "O momento linear é a massa vezes a velocidade, uma grandeza vetorial. A segunda lei, na forma geral, diz que a força resultante é a taxa de variação do momento. Se a força externa resultante sobre um sistema é nula, o momento total do sistema se conserva.",
          "Nas colisões, o momento sempre se conserva, desde que forças externas sejam desprezíveis durante o choque. A energia cinética, não. Na colisão elástica ela se conserva. Na inelástica, parte se transforma em calor, deformação e som. Na perfeitamente inelástica, os corpos saem juntos, e a perda é a máxima possível compatível com a conservação do momento.",
          "O procedimento é: escreva a conservação do momento com sinais, resolva para a velocidade desconhecida e, só então, compare as energias para classificar a colisão.",
        ],
        quadro: [
          "ƒ p = m·v",
          "ƒ F_res = Δp/Δt",
          "ƒ Σp_antes = Σp_depois   (sem forças externas)",
          "Elástica: E_c se conserva · Inelástica: E_c diminui.",
          "Perfeitamente inelástica: saem juntos, v = (m₁v₁ + m₂v₂)/(m₁ + m₂).",
        ],
        exemplo: {
          enunciado: "Um carrinho de 2 kg a 3 m/s bate em outro de 1 kg parado e eles seguem unidos. Qual a velocidade final e quanta energia se perde?",
          resolucao: [
            "Momento: 2·3 + 1·0 = (2 + 1)·v → 6 = 3v → v = 2 m/s.",
            "Energia antes: ½·2·3² = 9 J.",
            "Energia depois: ½·3·2² = 6 J.",
            "Perda: 9 − 6 = 3 J, convertidos em calor e deformação. Colisão perfeitamente inelástica.",
          ],
        },
        pergunta: { texto: "Em qualquer colisão isolada de forças externas, o que sempre se conserva?", opcoes: ["Energia cinética", "Momento linear total", "A velocidade de cada corpo", "Apenas a massa de um dos corpos"], certa: 1, porque: "O momento linear total sempre se conserva. A energia cinética só se conserva nas colisões elásticas." },
      },
      {
        titulo: "Movimento circular e gravitação",
        fala: "Fechamos com uma ideia surpreendente: um objeto em movimento circular uniforme está acelerado, mesmo sem mudar de velocidade escalar.",
        explicacao: [
          "Velocidade é vetor: se a direção muda, há aceleração. No movimento circular uniforme, a aceleração aponta para o centro e vale v ao quadrado sobre r. Para que ela exista, é preciso uma força resultante apontando para o centro, a força centrípeta. Ela não é uma força nova: é o nome do papel desempenhado pela tensão, pelo atrito, pela normal ou pela gravidade.",
          "Newton percebeu que a gravidade que derruba a maçã é a mesma que mantém a Lua em órbita. A lei da gravitação universal diz que a força entre duas massas é G vezes o produto das massas dividido pelo quadrado da distância entre os centros.",
          "Combinando as duas ideias, para uma órbita circular, a gravidade faz o papel de centrípeta: G M m sobre r ao quadrado igual a m v ao quadrado sobre r. Isso dá a velocidade orbital, v igual à raiz de G M sobre r, que não depende da massa do satélite.",
        ],
        quadro: [
          "ƒ a_c = v²/r = ω²·r        v = ω·r",
          "ƒ F_c = m·v²/r  (aponta para o centro)",
          "ƒ F = G·M·m / r²     G ≈ 6,67 × 10⁻¹¹ N·m²/kg²",
          "Órbita circular: v = √(G·M/r), independente da massa do satélite.",
          "Período: T = 2πr / v.",
        ],
        exemplo: {
          enunciado: "Um carro faz uma curva de raio 50 m a 20 m/s. Qual a aceleração centrípeta e a força de atrito necessária para um carro de 1.000 kg?",
          resolucao: [
            "a_c = v²/r = 400 / 50 = 8 m/s².",
            "A força centrípeta é fornecida pelo atrito: F = m·a_c = 1.000 · 8 = 8.000 N.",
            "O atrito estático máximo é μ·m·g. Então é preciso μ ≥ 8.000 / (1.000 · 9,8) ≈ 0,82.",
            "Em piso molhado, μ é menor, e o carro derrapa. Por isso a velocidade nas curvas é limitada.",
          ],
        },
        pergunta: { texto: "Se a velocidade na curva dobra (mesmo raio), a força centrípeta necessária…", opcoes: ["Dobra", "Fica quatro vezes maior", "Cai pela metade", "Não muda"], certa: 1, porque: "F = m·v²/r depende do quadrado da velocidade. Dobrar v multiplica a força por 4." },
      },
    ],
  },
  /* -------------------------------------------------------------- QUÍMICA */
  {
    id: "quimica",
    titulo: "Química Geral: mol, equilíbrio, energia e pH",
    resumo: "Estequiometria, reagente limitante, equilíbrio químico, espontaneidade e pH, com contas resolvidas.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["quimica", "mol", "estequiometria", "equilibrio", "reagente", "limitante", "termodinamica", "ph", "acido", "faculdade", "universidade", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "Mol e estequiometria",
        fala: "A química quantitativa começa com uma ponte: ligar o mundo dos átomos, que não podemos contar, ao mundo das gramas, que podemos pesar.",
        explicacao: [
          "Essa ponte é o mol. Um mol é a quantidade de matéria que contém 6,022 vezes dez elevado a vinte e três entidades, o número de Avogadro. A massa molar, em gramas por mol, é numericamente igual à massa atômica ou molecular. A água, por exemplo, tem massa molar de dezoito gramas por mol.",
          "A quantidade de matéria é a massa dividida pela massa molar. A equação química balanceada diz em que proporção de mols as substâncias reagem: os coeficientes são razões de mols, e não de gramas. Esse é o erro mais comum de quem começa.",
          "O roteiro da estequiometria nunca muda: converter gramas em mols, usar a razão dos coeficientes e converter de volta em gramas. Antes de qualquer conta, confira se a equação está balanceada, isto é, com o mesmo número de átomos de cada elemento nos dois lados.",
        ],
        quadro: [
          "ƒ n = m / M     (mol = gramas ÷ massa molar)",
          "ƒ 1 mol = 6,022 × 10²³ entidades",
          "Coeficientes = proporção em MOLS, não em gramas.",
          "Roteiro: balancear → g → mol → razão dos coeficientes → mol → g.",
        ],
        exemplo: {
          enunciado: "Na reação 2 H₂ + O₂ → 2 H₂O, que massa de água se forma a partir de 4 g de H₂? (M do H₂ = 2 g/mol; da H₂O = 18 g/mol)",
          resolucao: [
            "Mols de H₂: n = 4 / 2 = 2 mol.",
            "Razão 2 H₂ : 2 H₂O é 1 : 1, então se formam 2 mol de H₂O.",
            "Massa de água: m = n · M = 2 · 18 = 36 g.",
            "Conferência: massa conservada — 4 g de H₂ mais 32 g de O₂ (1 mol) somam 36 g.",
          ],
        },
        pergunta: { texto: "Na combustão C + O₂ → CO₂, quantos gramas de CO₂ se formam a partir de 12 g de carbono? (C = 12 g/mol; CO₂ = 44 g/mol)", opcoes: ["12 g", "44 g", "56 g", "22 g"], certa: 1, porque: "12 g de C são 1 mol. A razão é 1 : 1, então se formam 1 mol de CO₂, que tem 44 g." },
      },
      {
        titulo: "Reagente limitante e rendimento",
        fala: "Na prática, quase nunca se mistura os reagentes na proporção exata. Um deles acaba primeiro e decide quanto produto existe.",
        explicacao: [
          "O reagente limitante é aquele que se esgota primeiro e, por isso, limita a quantidade de produto. O outro está em excesso e sobra. Para descobrir quem é o limitante, divida a quantidade de mols de cada reagente pelo seu coeficiente: o menor quociente indica o limitante.",
          "A quantidade de produto calculada a partir do limitante é o rendimento teórico, o máximo possível. O que se obtém de fato no laboratório costuma ser menor, por reações incompletas, perdas e reações paralelas. O rendimento percentual é a razão entre o real e o teórico, vezes cem.",
          "Dois cuidados: nunca compare gramas para decidir o limitante, compare mols divididos pelos coeficientes; e lembre que rendimento acima de cem por cento indica erro, em geral produto impuro ou úmido.",
        ],
        quadro: [
          "Limitante: menor valor de (mols ÷ coeficiente).",
          "Produto máximo = calculado a partir do limitante.",
          "ƒ rendimento (%) = (massa real / massa teórica) × 100",
          "Rendimento > 100% sinaliza erro experimental.",
        ],
        exemplo: {
          enunciado: "N₂ + 3 H₂ → 2 NH₃. Misturam-se 28 g de N₂ e 3 g de H₂. Quem é o limitante e qual o rendimento se forem obtidos 12 g de NH₃? (N₂ = 28; H₂ = 2; NH₃ = 17 g/mol)",
          resolucao: [
            "Mols: N₂ = 28/28 = 1 mol; H₂ = 3/2 = 1,5 mol.",
            "Divida pelos coeficientes: N₂: 1/1 = 1; H₂: 1,5/3 = 0,5. O menor é o H₂: ele é o limitante.",
            "NH₃ teórico: 1,5 mol H₂ × (2/3) = 1,0 mol → 17 g.",
            "Rendimento = 12 / 17 × 100 ≈ 70,6%.",
          ],
        },
        pergunta: { texto: "2 mol de A reagem com 1 mol de B (A + 2B → C). Há 3 mol de A e 4 mol de B. O limitante é…", opcoes: ["A", "B", "Nenhum", "Não dá para saber"], certa: 1, porque: "A: 3/1 = 3. B: 4/2 = 2. O menor quociente é o de B, que se esgota primeiro." },
      },
      {
        titulo: "Equilíbrio químico",
        fala: "Muitas reações não vão até o fim: chegam a um ponto em que a reação direta e a inversa se igualam. Isso é o equilíbrio.",
        explicacao: [
          "No equilíbrio, as velocidades das reações direta e inversa são iguais e as concentrações param de variar, embora a reação continue acontecendo nos dois sentidos. Por isso se diz que o equilíbrio é dinâmico, e não que a reação parou.",
          "A constante de equilíbrio, K, é a razão entre o produto das concentrações dos produtos e o das concentrações dos reagentes, cada uma elevada ao seu coeficiente. K grande indica equilíbrio favorável aos produtos; K pequeno, aos reagentes. K depende apenas da temperatura.",
          "Para uma mistura fora do equilíbrio, calculamos o quociente de reação Q com a mesma fórmula. Se Q é menor que K, a reação avança para os produtos; se é maior, volta para os reagentes. O princípio de Le Chatelier prevê o mesmo qualitativamente: o sistema reage a uma perturbação de forma a atenuá-la.",
        ],
        quadro: [
          "ƒ aA + bB ⇌ cC + dD   ⇒   K = [C]ᶜ[D]ᵈ / ([A]ᵃ[B]ᵇ)",
          "Q < K → desloca para os produtos · Q > K → para os reagentes.",
          "K só muda com a temperatura. Catalisador não altera K.",
          "Le Chatelier: o sistema se opõe à perturbação.",
        ],
        exemplo: {
          enunciado: "Em H₂ + I₂ ⇌ 2 HI, as concentrações de equilíbrio são [H₂] = 0,5; [I₂] = 0,5 e [HI] = 1,0 mol/L. Calcule K e diga o que acontece se uma mistura tiver [H₂] = [I₂] = 0,5 e [HI] = 3,0.",
          resolucao: [
            "K = [HI]² / ([H₂][I₂]) = 1,0² / (0,5 · 0,5) = 1 / 0,25 = 4.",
            "Na outra mistura: Q = 3,0² / (0,5 · 0,5) = 9 / 0,25 = 36.",
            "Como Q (36) > K (4), há produto demais.",
            "A reação vai no sentido inverso, consumindo HI e formando H₂ e I₂, até Q = 4.",
          ],
        },
        pergunta: { texto: "Num equilíbrio, adicionar um catalisador…", opcoes: ["Aumenta K", "Diminui K", "Acelera a chegada ao equilíbrio sem mudar K", "Desloca o equilíbrio para os produtos"], certa: 2, porque: "O catalisador acelera igualmente as reações direta e inversa. O equilíbrio é atingido mais rápido, mas K e as concentrações finais não mudam." },
      },
      {
        titulo: "Energia e espontaneidade",
        fala: "Por que algumas reações ocorrem sozinhas e outras não? A resposta envolve duas grandezas: energia e desordem.",
        explicacao: [
          "A entalpia, delta H, mede o calor trocado à pressão constante: negativa nas reações exotérmicas, positiva nas endotérmicas. A entropia, delta S, mede a dispersão da energia e da matéria: tende a crescer quando há mais gás ou mais partículas livres.",
          "A energia livre de Gibbs reúne os dois efeitos: delta G é delta H menos T vezes delta S, com T em kelvin. Uma transformação é espontânea, à temperatura e pressão constantes, quando delta G é negativo. Espontânea não quer dizer rápida: só diz que é termodinamicamente favorável.",
          "Há quatro casos. Delta H negativo e delta S positivo: espontânea em qualquer temperatura. Delta H positivo e delta S negativo: nunca. Nos outros dois, a temperatura decide, e existe uma temperatura de virada em que delta G é zero.",
        ],
        quadro: [
          "ƒ ΔG = ΔH − T·ΔS        (T em kelvin)",
          "ΔG < 0 espontânea · ΔG = 0 equilíbrio · ΔG > 0 não espontânea.",
          "ΔH < 0 e ΔS > 0: sempre espontânea.",
          "ΔH > 0 e ΔS < 0: nunca espontânea.",
          "Espontâneo ≠ rápido (cinética é outra história).",
        ],
        exemplo: {
          enunciado: "Uma reação tem ΔH = +30 kJ/mol e ΔS = +100 J/(mol·K). A partir de que temperatura ela é espontânea?",
          resolucao: [
            "Unidades: ΔS = 0,100 kJ/(mol·K), para combinar com ΔH em kJ.",
            "ΔG = 30 − T · 0,100. Temperatura de virada: ΔG = 0 → T = 30 / 0,100 = 300 K.",
            "Para T > 300 K, ΔG < 0: a reação é espontânea (o termo −TΔS vence o ΔH).",
            "Abaixo de 300 K, ΔG > 0: não espontânea. Cuidado com J contra kJ, o erro mais comum.",
          ],
        },
        pergunta: { texto: "Uma reação com ΔH < 0 e ΔS > 0 é…", opcoes: ["Espontânea apenas a baixa temperatura", "Espontânea apenas a alta temperatura", "Espontânea em qualquer temperatura", "Nunca espontânea"], certa: 2, porque: "ΔG = ΔH − TΔS: o primeiro termo é negativo e o segundo (−TΔS) também. A soma é sempre negativa." },
      },
      {
        titulo: "Ácidos, bases e pH",
        fala: "Fechamos com a escala mais usada do laboratório: o pH, uma forma compacta de dizer quão ácida é uma solução.",
        explicacao: [
          "O pH é o logaritmo decimal negativo da concentração de íons hidrogênio, em mols por litro. Como a escala é logarítmica, cada unidade de pH representa um fator dez na concentração: uma solução de pH 3 tem dez vezes mais H mais do que uma de pH 4.",
          "Na água, a 25 graus Celsius, o produto das concentrações de H mais e de hidróxido é dez elevado a menos quatorze. Daí vem que pH mais pOH é igual a quatorze. Soluções com pH menor que sete são ácidas, maior que sete, básicas, e igual a sete, neutras, nessa temperatura.",
          "Para ácidos e bases fortes, que se ionizam totalmente, a conta é direta a partir da concentração. Para ácidos fracos é preciso usar a constante de equilíbrio, o que fica para o passo seguinte do curso.",
        ],
        quadro: [
          "ƒ pH = −log [H⁺]        pOH = −log [OH⁻]",
          "ƒ pH + pOH = 14   (25 °C)",
          "Cada unidade de pH = fator 10 em [H⁺].",
          "Ácido forte: [H⁺] = concentração do ácido (monoprótico).",
        ],
        exemplo: {
          enunciado: "Calcule o pH de HCl 0,01 mol/L e de NaOH 0,001 mol/L (25 °C).",
          resolucao: [
            "HCl é ácido forte monoprótico: [H⁺] = 0,01 = 10⁻² mol/L.",
            "pH = −log(10⁻²) = 2.",
            "NaOH é base forte: [OH⁻] = 10⁻³, então pOH = 3.",
            "pH = 14 − 3 = 11.",
          ],
        },
        pergunta: { texto: "Uma solução A tem pH 3 e outra B, pH 5. A concentração de H⁺ em A é…", opcoes: ["2 vezes a de B", "100 vezes a de B", "1/100 da de B", "Igual à de B"], certa: 1, porque: "Duas unidades de pH são um fator 10² = 100. Quanto menor o pH, maior a [H⁺]." },
      },
    ],
  },

  /* ------------------------------------------------------------- BIOLOGIA */
  {
    id: "biologia",
    titulo: "Biologia Celular e Genética",
    resumo: "Do DNA à proteína, leis de Mendel, meiose e Hardy-Weinberg, com cruzamentos e probabilidades resolvidos.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["biologia", "genetica", "dna", "rna", "mendel", "meiose", "mitose", "celula", "hardy", "weinberg", "proteina", "faculdade", "universidade", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "Do DNA à proteína",
        fala: "A genética molecular se resume numa ideia: a informação flui do DNA para o RNA e dele para a proteína. É o dogma central da biologia.",
        explicacao: [
          "O DNA é uma dupla fita em que as bases se emparelham de forma específica: adenina com timina, citosina com guanina. Essa complementaridade permite copiar a molécula, e também ler a informação. Na transcrição, uma enzima, a RNA polimerase, usa uma das fitas como molde para sintetizar um RNA mensageiro, no qual a timina é substituída por uracila.",
          "Na tradução, os ribossomos leem o RNA mensageiro de três em três bases. Cada trio, chamado de códon, especifica um aminoácido, e a sequência de aminoácidos forma a proteína. O código é redundante, porque vários códons especificam o mesmo aminoácido, e quase universal entre os seres vivos.",
          "O códon AUG é o de início e codifica a metionina. Três códons, UAA, UAG e UGA, sinalizam parada e não codificam aminoácido algum. Uma mutação de ponto pode ser silenciosa, trocar um aminoácido ou criar uma parada prematura, com consequências muito diferentes.",
        ],
        quadro: [
          "ƒ DNA → (transcrição) → RNAm → (tradução) → proteína",
          "Pareamento: A–T, C–G no DNA; A–U no RNA.",
          "Códon = 3 bases = 1 aminoácido · AUG = início (Met) · UAA, UAG, UGA = parada.",
          "Código redundante e quase universal.",
        ],
        exemplo: {
          enunciado: "A fita molde 3′-TACGGC-5′ é transcrita. Qual o RNAm e que peptídeo se forma? (AUG = Met; CCG = Pro)",
          resolucao: [
            "Pareie base a base com a molde: T→A, A→U, C→G, G→C, G→C, C→G.",
            "RNAm = 5′-AUGCCG-3′ (o RNA é antiparalelo e usa U no lugar de T).",
            "Códons: AUG | CCG.",
            "AUG = metionina (início) e CCG = prolina. Peptídeo: Met–Pro.",
          ],
        },
        pergunta: { texto: "Qual RNAm é produzido a partir da fita molde 3′-TAC-5′?", opcoes: ["5′-ATG-3′", "5′-AUG-3′", "5′-UAC-3′", "5′-TAC-3′"], certa: 1, porque: "Complementar de T-A-C é A-U-G (U no lugar de T no RNA). AUG é o códon de início." },
      },
      {
        titulo: "Primeira lei de Mendel",
        fala: "Em 1866, Mendel, cruzando ervilhas, deduziu que a hereditariedade é transmitida em unidades discretas. Hoje as chamamos de genes.",
        explicacao: [
          "Cada indivíduo diploide tem dois alelos para cada gene, um de cada genitor. Quando os dois alelos são iguais, o indivíduo é homozigoto; quando são diferentes, heterozigoto. Em um caso de dominância completa, o fenótipo do heterozigoto é igual ao do homozigoto dominante.",
          "A primeira lei, a da segregação, diz que os dois alelos de um gene se separam na formação dos gametas, de modo que cada gameta leva apenas um. Cruzando dois heterozigotos Aa, metade dos gametas leva A e metade leva a, e as combinações possíveis dão um quarto de AA, metade de Aa e um quarto de aa.",
          "Quanto aos fenótipos, a proporção é de três dominantes para um recessivo. O quadro de Punnett organiza essas combinações. Para descobrir se um indivíduo dominante é homozigoto ou heterozigoto, faz-se o cruzamento-teste, com um recessivo aa.",
        ],
        quadro: [
          "Genótipo: AA, Aa, aa · Fenótipo: o que se observa.",
          "ƒ Aa × Aa → ¼ AA : ½ Aa : ¼ aa   (fenótipos 3 : 1)",
          "Segregação: cada gameta leva 1 alelo de cada gene.",
          "Cruzamento-teste: indivíduo dominante × aa.",
        ],
        exemplo: {
          enunciado: "Em ervilhas, semente amarela (A) domina a verde (a). Cruzando duas plantas heterozigotas, que fração dos descendentes é amarela? E se o parceiro for aa?",
          resolucao: [
            "Aa × Aa: gametas A e a de cada lado → AA, Aa, Aa, aa.",
            "Amarelas são AA ou Aa: 3 de 4, ou 75%. Verdes: 25%.",
            "Aa × aa: gametas A, a contra a, a → Aa, Aa, aa, aa.",
            "Metade amarela (50%) e metade verde: é a proporção do cruzamento-teste de um heterozigoto.",
          ],
        },
        pergunta: { texto: "No cruzamento Aa × aa, a fração esperada de descendentes aa é…", opcoes: ["0", "1/4", "1/2", "3/4"], certa: 2, porque: "Aa produz gametas A e a (metade cada); aa produz só a. Metade dos filhos é Aa e metade é aa." },
      },
      {
        titulo: "Segunda lei de Mendel e probabilidade",
        fala: "Quando acompanhamos dois genes ao mesmo tempo, a probabilidade se torna a melhor ferramenta, e o quadro gigante de Punnett perde a utilidade.",
        explicacao: [
          "A segunda lei, a da segregação independente, afirma que genes em cromossomos diferentes se distribuem nos gametas de forma independente um do outro. Um indivíduo AaBb produz, portanto, quatro tipos de gametas em proporções iguais: AB, Ab, aB e ab, cada um com um quarto de probabilidade.",
          "A grande simplificação é tratar cada gene separadamente e multiplicar as probabilidades, já que os eventos são independentes. Em um cruzamento di-híbrido AaBb por AaBb, a proporção fenotípica clássica é de nove para três para três para um.",
          "Atenção ao limite da lei: ela vale para genes em cromossomos diferentes ou muito distantes no mesmo cromossomo. Genes próximos tendem a ser herdados juntos, o que se chama de ligação gênica, e as proporções mudam.",
        ],
        quadro: [
          "AaBb produz AB, Ab, aB, ab — ¼ cada (genes independentes).",
          "ƒ AaBb × AaBb → 9 A_B_ : 3 A_bb : 3 aaB_ : 1 aabb",
          "Eventos independentes: multiplique as probabilidades.",
          "Genes ligados (mesmo cromossomo, próximos) violam a independência.",
        ],
        exemplo: {
          enunciado: "No cruzamento AaBb × AaBb, qual a probabilidade de descendente com fenótipo dominante nos dois genes? E de aabb?",
          resolucao: [
            "Para cada gene, Aa × Aa dá ¾ dominante e ¼ recessivo (o mesmo para B).",
            "P(A_ e B_) = ¾ × ¾ = 9/16.",
            "P(aa e bb) = ¼ × ¼ = 1/16.",
            "Conferência: 9 + 3 + 3 + 1 = 16 combinações, que é a proporção 9:3:3:1.",
          ],
        },
        pergunta: { texto: "No cruzamento AaBb × aabb, a probabilidade de descendente aabb é…", opcoes: ["1/16", "1/8", "1/4", "1/2"], certa: 2, porque: "Aa × aa → ½ aa; Bb × bb → ½ bb. Independentes: ½ × ½ = ¼." },
      },
      {
        titulo: "Meiose e variabilidade",
        fala: "A reprodução sexuada só funciona porque existe um tipo especial de divisão que reduz pela metade o número de cromossomos: a meiose.",
        explicacao: [
          "Na mitose, uma célula dá origem a duas células geneticamente idênticas, com o mesmo número de cromossomos. É o processo do crescimento e da renovação dos tecidos. Na meiose, uma célula diploide passa por duas divisões consecutivas e origina quatro células haploides, os gametas, geneticamente diferentes entre si.",
          "A variabilidade surge de dois mecanismos. O primeiro é o crossing-over, a troca de segmentos entre cromossomos homólogos na prófase I. O segundo é a segregação independente dos cromossomos homólogos na anáfase I, em que cada par se orienta ao acaso.",
          "Só a segregação independente já gera um número enorme de combinações: com n pares de cromossomos, há dois elevado a n gametas possíveis. Na espécie humana, com vinte e três pares, isso dá mais de oito milhões, antes mesmo de contar o crossing-over e a fecundação.",
        ],
        quadro: [
          "Mitose: 1 célula 2n → 2 células 2n idênticas.",
          "Meiose: 1 célula 2n → 4 células n, diferentes entre si.",
          "Variabilidade: crossing-over (prófase I) + segregação independente (anáfase I).",
          "ƒ gametas possíveis (sem crossing-over) = 2ⁿ",
        ],
        exemplo: {
          enunciado: "Quantos tipos de gametas, no mínimo, um ser humano pode produzir apenas pela segregação independente dos cromossomos? (n = 23)",
          resolucao: [
            "Cada par de homólogos se orienta ao acaso: 2 possibilidades por par.",
            "Os pares são independentes, então multiplicam-se: 2 × 2 × … (23 vezes) = 2²³.",
            "2²³ = 8.388.608.",
            "Esse número ainda ignora o crossing-over e a combinação dos dois gametas na fecundação.",
          ],
        },
        pergunta: { texto: "Uma célula 2n passa por meiose completa. Quantas células, e com que ploidia, resultam?", opcoes: ["2 células 2n", "2 células n", "4 células n", "4 células 2n"], certa: 2, porque: "A meiose tem duas divisões e reduz a ploidia: quatro células haploides (n)." },
      },
      {
        titulo: "Genética de populações: Hardy-Weinberg",
        fala: "Fechando o curso, saímos do indivíduo para a população: como as frequências dos alelos se comportam de uma geração para outra?",
        explicacao: [
          "O princípio de Hardy-Weinberg diz que, numa população grande, com cruzamentos ao acaso, sem mutação, migração nem seleção, as frequências alélicas se mantêm constantes ao longo das gerações, e as frequências genotípicas atingem proporções previsíveis em uma única geração.",
          "Para um gene com dois alelos, de frequências p e q, com p mais q igual a um, as frequências dos genótipos são p ao quadrado, dois p q e q ao quadrado, e essas somam um. Daí se calcula a proporção de heterozigotos, que não são visíveis no fenótipo, a partir da frequência do fenótipo recessivo.",
          "O valor do modelo está nos desvios. Se as frequências observadas diferem das esperadas, alguma das condições está sendo violada: há seleção, endogamia, migração ou deriva genética. O princípio funciona como uma hipótese nula da evolução.",
        ],
        quadro: [
          "ƒ p + q = 1",
          "ƒ p² + 2pq + q² = 1   (AA, Aa, aa)",
          "Hipóteses: população grande, acasalamento ao acaso, sem mutação, migração ou seleção.",
          "Desvios do equilíbrio revelam seleção, endogamia, migração ou deriva.",
        ],
        exemplo: {
          enunciado: "Uma doença recessiva afeta 4 em cada 100 pessoas (aa = 0,04). Qual a frequência de portadores (Aa), supondo equilíbrio de Hardy-Weinberg?",
          resolucao: [
            "q² = 0,04, então q = √0,04 = 0,2.",
            "p = 1 − q = 0,8.",
            "Portadores: 2pq = 2 × 0,8 × 0,2 = 0,32.",
            "Conferência: p² + 2pq + q² = 0,64 + 0,32 + 0,04 = 1. Há 32% de portadores, oito vezes mais do que de afetados.",
          ],
        },
        pergunta: { texto: "Se q = 0,1 para um alelo recessivo, a frequência de indivíduos aa esperada é…", opcoes: ["0,1", "0,01", "0,18", "0,2"], certa: 1, porque: "aa = q² = 0,1² = 0,01, ou 1%." },
      },
    ],
  },

  /* ------------------------------------------------------- MICROECONOMIA */
  {
    id: "microeconomia",
    titulo: "Microeconomia: mercados, elasticidade e lucro",
    resumo: "Oferta e demanda, elasticidade, custos, concorrência perfeita e monopólio, com contas e gráficos mentais.",
    modo: "financas",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["economia", "microeconomia", "oferta", "demanda", "elasticidade", "monopolio", "custo", "lucro", "mercado", "faculdade", "universidade", "usp"],
    fontes: [],
    passos: [
      {
        titulo: "Oferta, demanda e equilíbrio",
        fala: "A microeconomia começa com uma pergunta simples: como um mercado decide quanto se produz e a que preço?",
        explicacao: [
          "A curva de demanda mostra quanto os consumidores querem comprar a cada preço, e é decrescente: preço maior, quantidade demandada menor. A curva de oferta mostra quanto os produtores querem vender, e é crescente. O preço de equilíbrio é aquele em que as duas quantidades coincidem.",
          "Fora do equilíbrio, o mercado tende a se ajustar. Se o preço está acima do equilíbrio, há excesso de oferta e os vendedores baixam o preço; se está abaixo, há escassez e o preço sobe. Quando algo muda de fato, como a renda dos consumidores ou o custo de um insumo, é a curva inteira que se desloca, e não só o ponto.",
          "Intervenções como o preço teto, abaixo do equilíbrio, geram escassez, porque a quantidade demandada ao preço fixado supera a ofertada. Entender esse mecanismo é mais importante do que decorar gráficos.",
        ],
        quadro: [
          "Demanda: P ↑ ⇒ Qd ↓ · Oferta: P ↑ ⇒ Qs ↑.",
          "ƒ Equilíbrio: Qd(P*) = Qs(P*)",
          "Mudou renda, gosto, custo, tecnologia → a CURVA desloca.",
          "Mudou só o preço → movimento ao longo da curva.",
          "Preço teto abaixo do equilíbrio → escassez.",
        ],
        exemplo: {
          enunciado: "Qd = 100 − 2P e Qs = 20 + 2P. Ache o equilíbrio e o efeito de um preço teto de 15.",
          resolucao: [
            "Iguale: 100 − 2P = 20 + 2P → 80 = 4P → P* = 20.",
            "Quantidade: Q* = 100 − 2·20 = 60 (confira: 20 + 2·20 = 60).",
            "Com teto P = 15: Qd = 100 − 30 = 70 e Qs = 20 + 30 = 50.",
            "Escassez de 70 − 50 = 20 unidades: os consumidores querem mais do que os produtores ofertam.",
          ],
        },
        pergunta: { texto: "A renda dos consumidores sobe e o bem é normal. O que acontece com preço e quantidade de equilíbrio?", opcoes: ["Ambos caem", "Preço sobe e quantidade cai", "Ambos sobem", "Nada muda"], certa: 2, porque: "A demanda se desloca para a direita. Com oferta inalterada, o novo equilíbrio tem preço e quantidade maiores." },
      },
      {
        titulo: "Elasticidade",
        fala: "Saber que a demanda cai quando o preço sobe é pouco. A pergunta útil é: cai quanto? A elasticidade responde.",
        explicacao: [
          "A elasticidade-preço da demanda é a variação percentual da quantidade dividida pela variação percentual do preço. Como a demanda é decrescente, o valor é negativo, e em geral se analisa o módulo. Se o módulo é maior que um, a demanda é elástica: a quantidade reage mais que proporcionalmente. Se é menor que um, é inelástica.",
          "Isso tem uma consequência direta sobre a receita. Quando a demanda é inelástica, aumentar o preço faz a receita crescer, porque a perda de quantidade é pequena. Quando é elástica, aumentar o preço reduz a receita. Bens com poucos substitutos e essenciais tendem a ser inelásticos.",
          "Uma ressalva importante: a elasticidade não é a inclinação da curva. Em uma demanda linear, a elasticidade varia ao longo da reta, e é unitária no ponto médio.",
        ],
        quadro: [
          "ƒ E = (ΔQ/Q) / (ΔP/P) = %ΔQ / %ΔP",
          "|E| > 1 elástica · |E| < 1 inelástica · |E| = 1 unitária.",
          "Inelástica: P ↑ ⇒ receita ↑ · Elástica: P ↑ ⇒ receita ↓.",
          "Mais substitutos e mais tempo → mais elástica.",
        ],
        exemplo: {
          enunciado: "O preço de um bem sobe de R$ 10 para R$ 12 e a quantidade vendida cai de 100 para 90. Calcule a elasticidade e o efeito sobre a receita.",
          resolucao: [
            "%ΔP = (12 − 10)/10 = +20%.",
            "%ΔQ = (90 − 100)/100 = −10%.",
            "E = −10% / 20% = −0,5, em módulo 0,5 < 1: demanda inelástica.",
            "Receita: antes 10 × 100 = R$ 1.000; depois 12 × 90 = R$ 1.080. A receita subiu, como previsto.",
          ],
        },
        pergunta: { texto: "A demanda é elástica (|E| = 2). A loja aumenta o preço em 5%. A receita…", opcoes: ["Sobe", "Cai", "Fica igual", "Não dá para saber"], certa: 1, porque: "Com |E| = 2, a quantidade cai cerca de 10%, mais que os 5% do preço. A receita (P × Q) diminui." },
      },
      {
        titulo: "Custos e maximização de lucro",
        fala: "Uma empresa competitiva tem de responder a uma só pergunta: quanto produzir. A resposta vem do custo marginal.",
        explicacao: [
          "O custo marginal é o custo de produzir uma unidade adicional. A receita marginal, para uma empresa que toma o preço como dado, é o próprio preço. Enquanto cada unidade adicional rende mais do que custa, vale produzi-la. O lucro é máximo quando a receita marginal iguala o custo marginal.",
          "Daí o resultado fundamental da concorrência perfeita: a empresa produz a quantidade em que o preço é igual ao custo marginal, desde que o preço cubra o custo variável médio. Custos fixos já pagos, os custos afundados, não entram nessa decisão, porque não mudam com a quantidade.",
          "O lucro é a receita total menos o custo total. Calcular os dois no ponto escolhido é o que confirma se a empresa realmente está lucrando, ou apenas minimizando prejuízo.",
        ],
        quadro: [
          "ƒ CMg = dCT/dq        RMg = P (concorrência)",
          "ƒ Máximo lucro: RMg = CMg",
          "Lucro = RT − CT",
          "Custo afundado não entra na decisão marginal.",
        ],
        exemplo: {
          enunciado: "CT(q) = 100 + 10q + q². O preço de mercado é P = 50. Quanto produzir e qual o lucro?",
          resolucao: [
            "CMg = dCT/dq = 10 + 2q.",
            "P = CMg: 50 = 10 + 2q → q = 20.",
            "Receita: 50 × 20 = 1.000. Custo: 100 + 200 + 400 = 700.",
            "Lucro = 1.000 − 700 = 300.",
          ],
        },
        pergunta: { texto: "Uma empresa competitiva produz onde…", opcoes: ["Receita total é máxima", "Preço é igual ao custo marginal", "Custo médio é mínimo, sempre", "Custo fixo é zero"], certa: 1, porque: "Lucro máximo exige RMg = CMg, e para a empresa tomadora de preço RMg = P." },
      },
      {
        titulo: "Concorrência perfeita e monopólio",
        fala: "Por fim, comparamos dois extremos: o mercado com muitos competidores e o mercado com um único vendedor.",
        explicacao: [
          "Um monopolista enfrenta a demanda do mercado inteiro. Para vender mais, precisa baixar o preço de todas as unidades, e por isso a receita marginal fica abaixo do preço. Ele maximiza o lucro onde a receita marginal iguala o custo marginal, e então cobra, na curva de demanda, o preço correspondente a essa quantidade.",
          "O resultado é uma quantidade menor e um preço maior do que na concorrência perfeita. Existem consumidores dispostos a pagar mais do que custa produzir, mas que ficam sem o bem. Essa perda de bem-estar, que ninguém captura, é o peso morto do monopólio, e é a razão econômica da regulação e da defesa da concorrência.",
          "Um cuidado: nem todo monopólio é danoso por si só. Monopólios naturais, em que um único produtor é mais barato do que vários, como em redes de distribuição, são o caso em que a regulação de preços faz mais sentido do que tentar impor concorrência.",
        ],
        quadro: [
          "Monopólio: RMg < P · Maximiza em RMg = CMg.",
          "Q monopólio < Q concorrência · P monopólio > P concorrência.",
          "ƒ Peso morto = ½ · (P_m − CMg) · (Q_c − Q_m)   (demanda e custo marginal lineares)",
          "Monopólio natural → regulação de preços.",
        ],
        exemplo: {
          enunciado: "Demanda P = 100 − Q, custo marginal constante CMg = 20. Compare monopólio e concorrência perfeita.",
          resolucao: [
            "Concorrência: P = CMg → 100 − Q = 20 → Q = 80, P = 20.",
            "Monopólio: RT = (100 − Q)Q = 100Q − Q², logo RMg = 100 − 2Q. Com RMg = CMg: 100 − 2Q = 20 → Q = 40.",
            "Preço do monopolista: P = 100 − 40 = 60. Lucro = (60 − 20) × 40 = 1.600.",
            "Peso morto = ½ × (60 − 20) × (80 − 40) = ½ × 40 × 40 = 800.",
          ],
        },
        pergunta: { texto: "Em relação à concorrência perfeita, um monopolista (sem discriminação de preço) tende a…", opcoes: ["Produzir mais e cobrar menos", "Produzir menos e cobrar mais", "Produzir o mesmo e cobrar o mesmo", "Produzir mais e cobrar mais"], certa: 1, porque: "Como RMg < P, o ponto RMg = CMg ocorre em quantidade menor, e o preço lido na demanda é maior." },
      },
    ],
  },

  /* ------------------------------------------------------- LÓGICA E DISCRETA */
  {
    id: "discreta",
    titulo: "Lógica e Matemática Discreta",
    resumo: "Proposições, contagem, indução matemática e o princípio da casa dos pombos, a base de qualquer curso de computação.",
    modo: "estudos",
    professor: "aurelio",
    nivel: "graduacao",
    minutos: 40,
    tags: ["logica", "discreta", "proposicao", "contagem", "combinatoria", "inducao", "conjuntos", "demonstracao", "matematica", "faculdade", "universidade", "usp", "computacao"],
    fontes: [],
    passos: [
      {
        titulo: "Proposições e equivalências",
        fala: "A matemática se apoia numa lógica precisa. Antes de provar qualquer coisa, é preciso saber o que significa dizer que uma afirmação é verdadeira.",
        explicacao: [
          "Uma proposição é uma sentença que é verdadeira ou falsa, e nunca as duas. Com os conectivos, formamos proposições compostas: a negação, a conjunção, que significa e, a disjunção, que significa ou inclusivo, e a implicação, lida como se p então q.",
          "A implicação costuma confundir. A afirmação p implica q só é falsa em uma situação: quando p é verdadeira e q é falsa. Se p é falsa, a implicação é verdadeira, por vacuidade. Ela é equivalente a não p ou q, o que permite reescrevê-la com os outros conectivos.",
          "Duas fórmulas são equivalentes quando têm a mesma tabela-verdade. As leis de De Morgan dizem que negar uma conjunção equivale à disjunção das negações, e vice-versa. A contrapositiva de p implica q, que é não q implica não p, é sempre equivalente à original, e é a base da prova por contraposição. A recíproca, q implica p, não é.",
        ],
        quadro: [
          "ƒ p → q  ≡  ¬p ∨ q   (falsa só se p é V e q é F)",
          "ƒ ¬(p ∧ q) ≡ ¬p ∨ ¬q       ¬(p ∨ q) ≡ ¬p ∧ ¬q   (De Morgan)",
          "Contrapositiva: p → q ≡ ¬q → ¬p.",
          "Recíproca (q → p) NÃO é equivalente.",
        ],
        exemplo: {
          enunciado: "Mostre pela tabela-verdade que ¬(p ∧ q) ≡ ¬p ∨ ¬q.",
          resolucao: [
            "Há quatro linhas: (p, q) = (V,V), (V,F), (F,V), (F,F).",
            "p ∧ q vale V, F, F, F; logo ¬(p ∧ q) vale F, V, V, V.",
            "¬p vale F, F, V, V; ¬q vale F, V, F, V; logo ¬p ∨ ¬q vale F, V, V, V.",
            "As colunas coincidem nas quatro linhas: as fórmulas são equivalentes.",
          ],
        },
        pergunta: { texto: "A contrapositiva de “se chove, então a rua molha” é…", opcoes: ["Se a rua molha, então chove", "Se não chove, então a rua não molha", "Se a rua não molha, então não chove", "Se chove, então a rua não molha"], certa: 2, porque: "A contrapositiva de p → q é ¬q → ¬p. As outras opções são a recíproca, a inversa e uma afirmação incompatível com a original." },
      },
      {
        titulo: "Conjuntos e contagem",
        fala: "Contar bem é uma habilidade central em computação, probabilidade e estatística. A combinatória permite contar sem listar.",
        explicacao: [
          "Para dois conjuntos, o número de elementos da união é a soma dos tamanhos menos o tamanho da interseção. Isso é a inclusão e exclusão, e evita contar duas vezes o que está nos dois conjuntos.",
          "O princípio multiplicativo diz que, se uma escolha tem m maneiras e outra tem n, independentes, juntas têm m vezes n. As permutações contam ordenações de n objetos distintos, em n fatorial maneiras. As combinações contam escolhas sem ordem, e valem n fatorial dividido por k fatorial vezes n menos k fatorial.",
          "Para escolher entre permutação e combinação, pergunte-se: a ordem importa? Uma senha em que a ordem importa usa o princípio multiplicativo ou arranjos. Escolher uma comissão em que a ordem não importa usa combinações.",
        ],
        quadro: [
          "ƒ |A ∪ B| = |A| + |B| − |A ∩ B|",
          "Princípio multiplicativo: m maneiras × n maneiras = m·n.",
          "ƒ Permutações de n: n!",
          "ƒ C(n, k) = n! / (k! (n − k)!)",
          "A ordem importa? Sim → multiplicar/arranjar · Não → combinação.",
        ],
        exemplo: {
          enunciado: "Numa turma de 60 alunos, 35 estudam inglês, 28 estudam espanhol e 10 estudam os dois. Quantos não estudam nenhum? E quantas senhas de 4 dígitos distintos existem?",
          resolucao: [
            "União: 35 + 28 − 10 = 53 alunos estudam pelo menos um idioma.",
            "Nenhum: 60 − 53 = 7 alunos.",
            "Senha de 4 dígitos distintos (a ordem importa): 10 × 9 × 8 × 7 = 5.040.",
            "Comissão de 3 entre 10 pessoas (ordem não importa): C(10, 3) = 10·9·8 / 3! = 120.",
          ],
        },
        pergunta: { texto: "De quantas maneiras se escolhe uma comissão de 2 pessoas entre 6?", opcoes: ["12", "15", "30", "36"], certa: 1, porque: "C(6, 2) = 6·5/2 = 15. Como a ordem não importa, divide-se os 30 pares ordenados por 2." },
      },
      {
        titulo: "Indução matemática",
        fala: "Como provar que uma propriedade vale para infinitos números? A indução é a técnica que transforma uma prova infinita em duas verificações finitas.",
        explicacao: [
          "A indução funciona como uma fileira de dominós. Se o primeiro cai, e se a queda de qualquer dominó derruba o seguinte, então todos caem. Em termos matemáticos, prova-se a base, a propriedade para o primeiro valor, e o passo indutivo: assumindo que vale para n, a hipótese de indução, demonstra-se que vale para n mais um.",
          "O erro clássico é esquecer a base, ou usar na prova do passo algo que só seria verdade se o resultado já estivesse demonstrado. A hipótese de indução é uma suposição legítima apenas para o n escolhido, e o trabalho é transformar a expressão de n mais um em algo que contenha a de n.",
          "A indução aparece em toda a computação: para provar a correção de algoritmos recursivos, de laços com invariantes e as fórmulas de somatórios.",
        ],
        quadro: [
          "1) Base: vale para n = n₀.",
          "2) Passo: se vale para n (hipótese), então vale para n + 1.",
          "ƒ Conclusão: vale para todo n ≥ n₀.",
          "Esquecer a base invalida a prova.",
        ],
        exemplo: {
          enunciado: "Prove por indução que 1 + 2 + … + n = n(n + 1)/2.",
          resolucao: [
            "Base (n = 1): lado esquerdo = 1; lado direito = 1·2/2 = 1. ✓",
            "Hipótese: 1 + … + n = n(n + 1)/2.",
            "Passo: 1 + … + n + (n + 1) = n(n + 1)/2 + (n + 1) = (n + 1)(n/2 + 1) = (n + 1)(n + 2)/2.",
            "Isso é a fórmula com n + 1 no lugar de n. Logo vale para todo n ≥ 1. ∎",
          ],
        },
        pergunta: { texto: "No passo indutivo, a hipótese de indução é…", opcoes: ["A tese para n + 1", "A suposição de que a propriedade vale para n", "A verificação do caso n = 1", "A negação da tese"], certa: 1, porque: "Supõe-se P(n) verdadeira e, a partir disso, prova-se P(n + 1). A verificação de n = 1 é a base." },
      },
      {
        titulo: "Casa dos pombos",
        fala: "Fechamos com um princípio quase trivial, e por isso mesmo poderosíssimo: se há mais pombos do que casas, alguma casa tem mais de um pombo.",
        explicacao: [
          "O princípio da casa dos pombos diz que, ao distribuir n mais um objetos em n caixas, alguma caixa recebe pelo menos dois. Na forma geral, ao distribuir m objetos em n caixas, alguma caixa recebe pelo menos o teto de m sobre n objetos.",
          "A graça está em identificar quem são os pombos e quem são as casas. É uma técnica de existência: não diz qual caixa tem o excesso, só garante que existe. Por isso aparece em provas sobre repetições, colisões em tabelas hash e compressão de dados.",
          "Essa é uma ótima ilustração do que significa provar em matemática: uma afirmação sobre qualquer distribuição possível, verificada sem examinar nenhuma delas.",
        ],
        quadro: [
          "n + 1 objetos em n caixas ⇒ alguma caixa tem ≥ 2.",
          "ƒ m objetos em n caixas ⇒ alguma caixa tem ≥ ⌈m / n⌉",
          "Passo-chave: definir quem são as caixas.",
          "Prova de existência: não diz qual caixa.",
        ],
        exemplo: {
          enunciado: "Num grupo de 25 pessoas, prove que pelo menos 3 nasceram no mesmo mês.",
          resolucao: [
            "Caixas: os 12 meses do ano. Objetos: as 25 pessoas.",
            "Pelo princípio geral, alguma caixa tem pelo menos ⌈25/12⌉ pessoas.",
            "25/12 ≈ 2,08, e o teto é 3.",
            "Logo existe um mês com pelo menos 3 aniversariantes. ∎",
          ],
        },
        pergunta: { texto: "Quantas pessoas são necessárias, no mínimo, para garantir que duas façam aniversário no mesmo dia da semana?", opcoes: ["7", "8", "14", "15"], certa: 1, porque: "Há 7 caixas (dias da semana). Com 8 pessoas, alguma caixa recebe pelo menos duas." },
      },
    ],
  },
];
