/**
 * Catálogo de livros famosos: só metadados (título, autor, ano). Nenhum texto de livro é copiado para o app.
 * Para ler, o botão procura o título no Internet Archive; o que estiver disponível abre lá, no site deles.
 * Formato de cada linha: gênero | título | autor | ano | termo de busca (opcional, quando o original é em outra língua)
 */
export const GENEROS = [
  { id: "br", nome: "Literatura brasileira" },
  { id: "lit", nome: "Literatura mundial" },
  { id: "fil", nome: "Filosofia" },
  { id: "pol", nome: "Política e história" },
  { id: "cie", nome: "Ciência e matemática" },
  { id: "neg", nome: "Negócios e finanças" },
  { id: "des", nome: "Desenvolvimento pessoal" },
  { id: "psi", nome: "Psicologia e mente" },
  { id: "sau", nome: "Corpo e saúde" },
  { id: "esp", nome: "Espiritualidade e religião" },
  { id: "ave", nome: "Aventura e juvenil" },
  { id: "tec", nome: "Tecnologia" },
] as const;
export type GeneroId = (typeof GENEROS)[number]["id"];

const RAW = `
br|Dom Casmurro|Machado de Assis|1899
br|Memórias Póstumas de Brás Cubas|Machado de Assis|1881
br|Quincas Borba|Machado de Assis|1891
br|O Alienista|Machado de Assis|1882
br|O Cortiço|Aluísio Azevedo|1890
br|O Guarani|José de Alencar|1857
br|Iracema|José de Alencar|1865
br|Senhora|José de Alencar|1875
br|Vidas Secas|Graciliano Ramos|1938
br|Grande Sertão: Veredas|Guimarães Rosa|1956
br|O Ateneu|Raul Pompeia|1888
br|Os Sertões|Euclides da Cunha|1902
br|Macunaíma|Mário de Andrade|1928
br|A Moreninha|Joaquim Manuel de Macedo|1844
br|O Primo Basílio|Eça de Queirós|1878
br|Triste Fim de Policarpo Quaresma|Lima Barreto|1915
br|Capitães da Areia|Jorge Amado|1937
br|A Hora da Estrela|Clarice Lispector|1977
br|Mensagem|Fernando Pessoa|1934|Mensagem Pessoa
lit|Dom Quixote|Miguel de Cervantes|1605|Don Quixote
lit|Orgulho e Preconceito|Jane Austen|1813|Pride and Prejudice
lit|Crime e Castigo|Fiódor Dostoiévski|1866|Crime and Punishment
lit|Os Irmãos Karamazov|Fiódor Dostoiévski|1880|Brothers Karamazov
lit|Guerra e Paz|Liev Tolstói|1869|War and Peace
lit|Anna Kariênina|Liev Tolstói|1877|Anna Karenina
lit|Os Miseráveis|Victor Hugo|1862|Les Misérables
lit|O Conde de Monte Cristo|Alexandre Dumas|1844|Count of Monte Cristo
lit|Os Três Mosqueteiros|Alexandre Dumas|1844|Three Musketeers
lit|Moby Dick|Herman Melville|1851
lit|Frankenstein|Mary Shelley|1818
lit|Drácula|Bram Stoker|1897|Dracula
lit|O Retrato de Dorian Gray|Oscar Wilde|1890|Picture of Dorian Gray
lit|Hamlet|William Shakespeare|1603
lit|Romeu e Julieta|William Shakespeare|1597|Romeo and Juliet
lit|A Divina Comédia|Dante Alighieri|1320|Divine Comedy
lit|Odisseia|Homero|-700|Odyssey
lit|Ilíada|Homero|-750|Iliad
lit|Édipo Rei|Sófocles|-429|Oedipus
lit|Madame Bovary|Gustave Flaubert|1857
lit|O Processo|Franz Kafka|1925|The Trial Kafka
lit|A Metamorfose|Franz Kafka|1915|Metamorphosis Kafka
lit|1984|George Orwell|1949|Nineteen Eighty-Four
lit|A Revolução dos Bichos|George Orwell|1945|Animal Farm
lit|Grandes Esperanças|Charles Dickens|1861|Great Expectations
lit|Jane Eyre|Charlotte Brontë|1847
lit|O Morro dos Ventos Uivantes|Emily Brontë|1847|Wuthering Heights
fil|A República|Platão|-375|Republic Plato
fil|Apologia de Sócrates|Platão|-399|Apology Plato
fil|Ética a Nicômaco|Aristóteles|-340|Nicomachean Ethics
fil|Meditações|Marco Aurélio|180|Meditations Marcus Aurelius
fil|Cartas a Lucílio|Sêneca|65|Letters Seneca
fil|Manual de Epicteto|Epicteto|135|Enchiridion Epictetus
fil|Crítica da Razão Pura|Immanuel Kant|1781|Critique of Pure Reason
fil|Assim Falou Zaratustra|Friedrich Nietzsche|1883|Thus Spoke Zarathustra
fil|Além do Bem e do Mal|Friedrich Nietzsche|1886|Beyond Good and Evil
fil|Discurso do Método|René Descartes|1637|Discourse on Method
fil|Meditações Metafísicas|René Descartes|1641|Meditations on First Philosophy
fil|Ética|Baruch Spinoza|1677|Ethics Spinoza
fil|O Mundo como Vontade e Representação|Arthur Schopenhauer|1818|World as Will and Representation
fil|Pensamentos|Blaise Pascal|1670|Pensees Pascal
fil|Ensaios|Michel de Montaigne|1580|Essays Montaigne
fil|A Arte da Guerra|Sun Tzu|-500|Art of War Sun Tzu
pol|O Príncipe|Nicolau Maquiavel|1532|Prince Machiavelli
pol|Leviatã|Thomas Hobbes|1651|Leviathan Hobbes
pol|O Contrato Social|Jean-Jacques Rousseau|1762|Social Contract Rousseau
pol|A Riqueza das Nações|Adam Smith|1776|Wealth of Nations
pol|A Democracia na América|Alexis de Tocqueville|1835|Democracy in America
pol|O Federalista|Hamilton, Madison e Jay|1788|Federalist Papers
pol|Sobre a Liberdade|John Stuart Mill|1859|On Liberty
pol|O Capital|Karl Marx|1867|Capital Marx
pol|Casa-Grande & Senzala|Gilberto Freyre|1933|Casa-Grande Senzala
pol|Raízes do Brasil|Sérgio Buarque de Holanda|1936|Raizes do Brasil
cie|A Origem das Espécies|Charles Darwin|1859|Origin of Species
cie|Princípios Matemáticos|Isaac Newton|1687|Principia Newton
cie|Os Elementos|Euclides|-300|Elements Euclid
cie|Uma Breve História do Tempo|Stephen Hawking|1988|Brief History of Time
cie|Cosmos|Carl Sagan|1980|Cosmos Sagan
cie|O Gene Egoísta|Richard Dawkins|1976|Selfish Gene
cie|Sobre as Revoluções das Esferas Celestes|Nicolau Copérnico|1543|De revolutionibus orbium coelestium
cie|Diálogo sobre os Dois Máximos Sistemas do Mundo|Galileu Galilei|1632|Dialogue Concerning the Two Chief World Systems
neg|Pai Rico, Pai Pobre|Robert Kiyosaki|1997|Rich Dad Poor Dad
neg|O Homem Mais Rico da Babilônia|George S. Clason|1926|Richest Man in Babylon
neg|Pense e Enriqueça|Napoleon Hill|1937|Think and Grow Rich
neg|O Investidor Inteligente|Benjamin Graham|1949|Intelligent Investor
neg|A Psicologia Financeira|Morgan Housel|2020|Psychology of Money
neg|A Startup Enxuta|Eric Ries|2011|Lean Startup
neg|De Zero a Um|Peter Thiel|2014|Zero to One
neg|Como Fazer Amigos e Influenciar Pessoas|Dale Carnegie|1936|How to Win Friends and Influence People
neg|Os 7 Hábitos das Pessoas Altamente Eficazes|Stephen Covey|1989|Seven Habits Highly Effective People
des|Hábitos Atômicos|James Clear|2018|Atomic Habits
des|O Poder do Hábito|Charles Duhigg|2012|Power of Habit
des|Mindset|Carol Dweck|2006|Mindset Dweck
des|A Sutil Arte de Ligar o F*da-se|Mark Manson|2016|Subtle Art of Not Giving
des|Trabalho Focado|Cal Newport|2016|Deep Work
des|Essencialismo|Greg McKeown|2014|Essentialism
des|A Coragem de Não Agradar|Ichiro Kishimi|2013|Courage to Be Disliked
des|Os Quatro Compromissos|Don Miguel Ruiz|1997|Four Agreements
des|O Poder do Agora|Eckhart Tolle|1997|Power of Now
des|Comece pelo Porquê|Simon Sinek|2009|Start with Why
psi|Rápido e Devagar|Daniel Kahneman|2011|Thinking Fast and Slow
psi|Em Busca de Sentido|Viktor Frankl|1946|Man's Search for Meaning
psi|Flow|Mihaly Csikszentmihalyi|1990|Flow Csikszentmihalyi
psi|Influência|Robert Cialdini|1984|Influence Cialdini
psi|Inteligência Emocional|Daniel Goleman|1995|Emotional Intelligence
psi|A Interpretação dos Sonhos|Sigmund Freud|1899|Interpretation of Dreams
psi|O Homem e seus Símbolos|Carl Jung|1964|Man and His Symbols
psi|Antifrágil|Nassim Taleb|2012|Antifragile
sau|Por que Dormimos|Matthew Walker|2017|Why We Sleep
sau|Outlive: a arte e a ciência de viver mais|Peter Attia|2023|Outlive
sau|Anatomia do Treinamento de Força|Frédéric Delavier|2001|Strength Training Anatomy
sau|Nascido para Correr|Christopher McDougall|2009|Born to Run
sau|O Dilema do Onívoro|Michael Pollan|2006|Omnivore's Dilemma
esp|Bíblia Sagrada|Vários autores|0|Bible
esp|Confissões|Santo Agostinho|400|Confessions Augustine
esp|Imitação de Cristo|Tomás de Kempis|1418|Imitation of Christ
esp|Suma Teológica|São Tomás de Aquino|1274|Summa Theologica
esp|Bhagavad Gita|Vyasa|-200|Bhagavad Gita
esp|Tao Te Ching|Lao Tsé|-400|Tao Te King
esp|Dhammapada|Buda|-300|Dhammapada
esp|Alcorão|Texto sagrado do Islã|650|Quran
esp|Caminho de Perfeição|Santa Teresa de Ávila|1566|Way of Perfection
ave|O Pequeno Príncipe|Antoine de Saint-Exupéry|1943|Little Prince
ave|Alice no País das Maravilhas|Lewis Carroll|1865|Alice in Wonderland
ave|A Ilha do Tesouro|Robert Louis Stevenson|1883|Treasure Island
ave|Vinte Mil Léguas Submarinas|Júlio Verne|1870|Twenty Thousand Leagues
ave|A Volta ao Mundo em 80 Dias|Júlio Verne|1872|Around the World in Eighty Days
ave|Sherlock Holmes|Arthur Conan Doyle|1892|Adventures of Sherlock Holmes
ave|As Aventuras de Tom Sawyer|Mark Twain|1876|Adventures of Tom Sawyer
ave|O Hobbit|J. R. R. Tolkien|1937|Hobbit Tolkien
tec|O Mítico Homem-Mês|Frederick Brooks|1975|Mythical Man-Month
tec|Código Limpo|Robert C. Martin|2008|Clean Code
tec|Algoritmos: Teoria e Prática|Thomas Cormen|1990|Introduction to Algorithms
tec|O Programador Pragmático|Andrew Hunt|1999|Pragmatic Programmer
tec|A Catedral e o Bazar|Eric Raymond|1999|Cathedral and the Bazaar
tec|Computing Machinery and Intelligence|Alan Turing|1950|Computing Machinery and Intelligence
`.trim();

export type Livro = { id: string; genero: GeneroId; titulo: string; autor: string; ano: number; busca: string };

const slug = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export const CATALOGO: Livro[] = RAW.split("\n").map((linha) => {
  const [genero, titulo, autor, ano, busca] = linha.split("|");
  return { id: slug(titulo), genero: genero as GeneroId, titulo, autor, ano: Number(ano), busca: busca ?? titulo };
});

export const anoTexto = (a: number) => (a === 0 ? "antiga" : a < 0 ? `${-a} a.C.` : String(a));

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export function buscarCatalogo(q: string, genero: GeneroId | "todos" = "todos"): Livro[] {
  const t = norm(q).split(/\s+/).filter(Boolean);
  return CATALOGO.filter((l) => (genero === "todos" || l.genero === genero) && t.every((w) => norm(`${l.titulo} ${l.autor}`).includes(w)));
}

/** Parâmetros da busca no Internet Archive para um livro do catálogo (termos do título e último nome do autor). */
export function buscaDoLivro(l: Livro): { q: string; autor?: string } {
  const autor = /vários|texto sagrado|hamilton/i.test(l.autor) ? undefined : l.autor.replace(/^(São|Santo|Santa)\s+/i, "").split(/\s+/).slice(-1)[0];
  return { q: l.busca, autor };
}
