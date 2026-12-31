// Editorial packs, served without a key. Names/options are invariant across locales.
const { compile } = require("./custom-ai");
const { languages } = require("./answers");
const packs = new Map();
const local = (values) =>
  Object.fromEntries(languages.map((lang, i) => [lang, values[i]]));
const hp = "Harry Potter",
  disney = "Disney";
const wizard = "https://www.harrypotter.com/";
const fact = wizard + "fact-file/";
const person = fact + "characters-and-pets/";
const d = "https://d23.com/a-to-z/";
const money = fact + "objects/wizarding-money";
const goblet = wizard + "discover/films/harry-potter-and-the-goblet-of-fire";
function pack(title, level, rows) {
  const questions = rows.map(([angle, source, options, prompts]) => {
    const values = options.split("|");
    const q = compile({
      fact: title + " " + angle,
      angle,
      kind: /^\d+$/.test(values[0])
        ? values[0].length === 4
          ? "year"
          : "count"
        : "proper",
      options: values,
      questions: local(prompts.split("|")),
    });
    if (!q) throw Error("Invalid starter: " + angle);
    return { ...q, source };
  });
  packs.set(title.toLowerCase() + ":" + level, {
    titles: local(languages.map(() => title)),
    questions,
  });
}
function starter(title, level) {
  return packs.get(title.toLowerCase() + ":" + level);
}
module.exports = { starter };

pack(hp, "fan", [
  [
    "castle stairs",
    wizard + "features/10-cool-hogwarts-facts-to-impress-your-friends",
    "142|116|164|128",
    "Quante scale ci sono a Hogwarts nei libri?|How many staircases does Hogwarts have in the books?|¿Cuántas escaleras hay en Hogwarts en los libros?|Combien d’escaliers compte Poudlard dans les livres ?|Wie viele Treppen hat Hogwarts in den Büchern?|Quantas escadas há em Hogwarts nos livros?",
  ],
  [
    "first publication",
    wizard + "discover/books",
    "1997|1995|1998|1994",
    "In che anno uscì nel Regno Unito il primo romanzo di Harry Potter?|In what year was the first Harry Potter novel published in the UK?|¿En qué año se publicó la primera novela de Harry Potter en el Reino Unido?|En quelle année le premier roman Harry Potter est-il paru au Royaume-Uni ?|In welchem Jahr erschien der erste Harry-Potter-Roman in Großbritannien?|Em que ano o primeiro romance de Harry Potter foi publicado no Reino Unido?",
  ],
  [
    "snitch points",
    fact + "objects/golden-snitch",
    "150|100|75|200",
    "Quanti punti vale la cattura del Boccino d’Oro?|How many points is catching the Golden Snitch worth?|¿Cuántos puntos vale atrapar la snitch dorada?|Combien de points rapporte la capture du Vif d’or ?|Wie viele Punkte bringt der Fang des Goldenen Schnatzes?|Quantos pontos vale capturar o pomo de ouro?",
  ],
  [
    "sickles per galleon",
    money,
    "17|12|23|19",
    "Quanti falci d’argento servono per un galeone d’oro?|How many silver Sickles equal one gold Galleon?|¿Cuántos sickles de plata equivalen a un galeón de oro?|Combien de Mornilles d’argent valent un Gallion d’or ?|Wie viele Silbersickel ergeben eine Goldgalleone?|Quantos sicles de prata equivalem a um galeão de ouro?",
  ],
  [
    "Dursley county",
    fact + "locations/number-four-privet-drive",
    "Surrey|Kent|Sussex|Essex",
    "In quale contea inglese abitano i Dursley a Privet Drive?|In which English county do the Dursleys live on Privet Drive?|¿En qué condado inglés viven los Dursley en Privet Drive?|Dans quel comté anglais habitent les Dursley à Privet Drive ?|In welcher englischen Grafschaft wohnen die Dursleys im Ligusterweg?|Em qual condado inglês fica a casa dos Dursley na Rua dos Alfeneiros?",
  ],
  [
    "Beauxbatons head",
    person + "olympe-maxime",
    "Olympe|Colette|Aurore|Odette",
    "Qual è il nome di battesimo di Madame Maxime?|What is Madame Maxime’s first name?|¿Cuál es el nombre de pila de Madame Maxime?|Quel est le prénom de Madame Maxime ?|Wie lautet Madame Maximes Vorname?|Qual é o primeiro nome de Madame Maxime?",
  ],
  [
    "fourth film director",
    goblet,
    "Mike Newell|Chris Columbus|Alfonso Cuarón|David Yates",
    "Chi ha diretto il quarto film della saga di Harry Potter?|Who directed the fourth Harry Potter film?|¿Quién dirigió la cuarta película de Harry Potter?|Qui a réalisé le quatrième film Harry Potter ?|Wer führte beim vierten Harry-Potter-Film Regie?|Quem dirigiu o quarto filme de Harry Potter?",
  ],
  [
    "grey lady",
    person + "the-grey-lady",
    "Helena|Lucinda|Agatha|Marion",
    "Qual era il nome di battesimo della Dama Grigia di Hogwarts?|What was the first name of the Grey Lady of Hogwarts?|¿Cuál era el nombre de pila de la Dama Gris de Hogwarts?|Quel était le prénom de la Dame Grise de Poudlard ?|Wie hieß die Graue Dame von Hogwarts mit Vornamen?|Qual era o primeiro nome da Dama Cinzenta de Hogwarts?",
  ],
]);
pack(hp, "expert", [
  [
    "dragon blood",
    person + "albus-dumbledore",
    "12|9|16|7",
    "Quanti usi del sangue di drago si attribuiscono a Silente?|How many uses of dragon’s blood is Dumbledore credited with discovering?|¿Cuántos usos de la sangre de dragón se atribuyen a Dumbledore?|Combien d’usages du sang de dragon attribue-t-on à Dumbledore ?|Wie viele Anwendungen von Drachenblut soll Dumbledore entdeckt haben?|Quantos usos do sangue de dragão são atribuídos a Dumbledore?",
  ],
  [
    "quidditch fouls",
    wizard + "features/some-of-the-strangest-stories-of-the-wizarding-world",
    "700|360|850|520",
    "Quanti tipi di fallo furono commessi nella finale mondiale di Quidditch del 1473?|How many different fouls were committed in the 1473 Quidditch World Cup final?|¿Cuántos tipos de falta se cometieron en la final mundial de quidditch de 1473?|Combien de fautes différentes ont été commises en finale du Mondial de Quidditch de 1473 ?|Wie viele verschiedene Fouls gab es im Quidditch-WM-Finale 1473?|Quantos tipos de falta foram cometidos na final da Copa Mundial de Quadribol de 1473?",
  ],
  [
    "knuts per sickle",
    money,
    "29|31|24|21",
    "Quanti zellini di bronzo valgono una falce d’argento?|How many bronze Knuts make a silver Sickle?|¿Cuántos knuts de bronce vale un sickle de plata?|Combien de Noises de bronze valent une Mornille d’argent ?|Wie viele Bronzeknuts ergeben einen Silbersickel?|Quantos nuques de bronze equivalem a um sicle de prata?",
  ],
  [
    "fourth film release",
    goblet,
    "2005|2003|2006|2007",
    "In che anno uscì al cinema Harry Potter e il calice di fuoco?|What year did Harry Potter and the Goblet of Fire reach cinemas?|¿En qué año se estrenó Harry Potter y el cáliz de fuego?|En quelle année Harry Potter et la Coupe de feu est-il sorti au cinéma ?|In welchem Jahr kam Harry Potter und der Feuerkelch ins Kino?|Em que ano estreou Harry Potter e o Cálice de Fogo nos cinemas?",
  ],
  [
    "first cover artist",
    wizard + "news/bloomsbury-celebrates-harry-potter-25th-anniversary",
    "Thomas Taylor|Jim Kay|Quentin Blake|Jonny Duddle",
    "Chi illustrò la copertina della prima edizione britannica del primo romanzo?|Who illustrated the first UK edition’s cover of the first Harry Potter novel?|¿Quién ilustró la portada de la primera edición británica de la primera novela de Harry Potter?|Qui a illustré la couverture de la première édition britannique du premier Harry Potter ?|Wer gestaltete das Titelbild der britischen Erstausgabe des ersten Harry-Potter-Bands?|Quem ilustrou a capa da primeira edição britânica do primeiro livro de Harry Potter?",
  ],
  [
    "aragog mate",
    wizard + "features/which-forbidden-forest-creature-would-you-hang-out-with",
    "Mosag|Orga|Arachna|Morag",
    "Come si chiama la compagna di Aragog nella Foresta Proibita?|What is the name of Aragog’s mate in the Forbidden Forest?|¿Cómo se llama la pareja de Aragog en el Bosque Prohibido?|Comment s’appelle la compagne d’Aragog dans la Forêt interdite ?|Wie heißt Aragogs Gefährtin im Verbotenen Wald?|Como se chama a companheira de Aragogue na Floresta Proibida?",
  ],
  [
    "librarian",
    person + "madam-irma-pince",
    "Irma|Dora|Mabel|Elvira",
    "Qual è il nome di battesimo della bibliotecaria di Hogwarts ai tempi di Harry?|What is the first name of the Hogwarts librarian during Harry’s school years?|¿Cuál es el nombre de pila de la bibliotecaria de Hogwarts cuando estudia Harry?|Quel est le prénom de la bibliothécaire de Poudlard à l’époque de Harry ?|Wie heißt die Bibliothekarin von Hogwarts zu Harrys Schulzeit mit Vornamen?|Qual é o primeiro nome da bibliotecária de Hogwarts na época de Harry?",
  ],
  [
    "wandmaker",
    person + "garrick-ollivander",
    "Garrick|Cedric|Godwin|Edgar",
    "Qual è il nome di battesimo di Olivander, il venditore di bacchette?|What is the wandmaker Ollivander’s first name?|¿Cuál es el nombre de pila del fabricante de varitas Ollivander?|Quel est le prénom du fabricant de baguettes Ollivander ?|Wie lautet der Vorname des Zauberstabmachers Ollivander?|Qual é o primeiro nome do fabricante de varinhas Olivaras?",
  ],
]);
pack(disney, "fan", [
  [
    "first park",
    d + "disneyland/",
    "1955|1952|1959|1963",
    "In che anno aprì Disneyland in California?|What year did Disneyland open in California?|¿En qué año abrió Disneyland en California?|En quelle année Disneyland a-t-il ouvert en Californie ?|In welchem Jahr eröffnete Disneyland in Kalifornien?|Em que ano a Disneyland abriu na Califórnia?",
  ],
  [
    "snow white premiere",
    d + "snow-white-and-the-seven-dwarfs-film/",
    "1937|1932|1935|1940",
    "In che anno si tenne la prima a Hollywood del film d’animazione Biancaneve e i sette nani?|In what year did the animated Snow White and the Seven Dwarfs premiere in Hollywood?|¿En qué año se estrenó en Hollywood la película animada Blancanieves y los siete enanitos?|En quelle année le dessin animé Blanche-Neige et les Sept Nains a-t-il été présenté à Hollywood ?|Wann feierte der Zeichentrickfilm Schneewittchen und die sieben Zwerge in Hollywood Premiere (Jahr)?|Em que ano o desenho Branca de Neve e os Sete Anões estreou em Hollywood?",
  ],
  [
    "poppins oscars",
    "https://d23.com/oscar-winning-walt/",
    "5|3|6|8",
    "Quanti Oscar vinse il film originale di Mary Poppins?|How many Oscars did the original Mary Poppins win?|¿Cuántos premios Óscar ganó la película original de Mary Poppins?|Combien d’Oscars le premier film Mary Poppins a-t-il remportés ?|Wie viele Oscars gewann der Originalfilm Mary Poppins?|Quantos Oscars o filme original de Mary Poppins ganhou?",
  ],
  [
    "fantasia sequences",
    d + "fantasia-film/",
    "8|6|10|12",
    "Quante sequenze musicali principali compongono Fantasia del 1940?|How many main musical sequences make up the 1940 film Fantasia?|¿Cuántas secuencias musicales principales componen Fantasía de 1940?|Combien de séquences musicales principales composent Fantasia de 1940 ?|Wie viele musikalische Hauptsequenzen hat Fantasia von 1940?|Quantas sequências musicais principais compõem Fantasia de 1940?",
  ],
  [
    "genie voice",
    d + "genie/",
    "Robin Williams|Jim Carrey|Steve Martin|Eddie Murphy",
    "Chi dà la voce inglese al Genio in Aladdin del 1992?|Who voices the Genie in the original English version of Aladdin (1992)?|¿Quién da voz en inglés al Genio en Aladdín de 1992?|Qui prête sa voix au Génie en anglais dans Aladdin de 1992 ?|Wer spricht den Dschinni im englischen Original von Aladdin (1992)?|Quem dá voz ao Gênio na versão original em inglês de Aladdin de 1992?",
  ],
  [
    "mufasa voice",
    d + "mufasa/",
    "James Earl Jones|Morgan Freeman|Samuel L. Jackson|Danny Glover",
    "Chi doppia Mufasa nella versione inglese del Re Leone del 1994?|Who voices Mufasa in the English version of The Lion King (1994)?|¿Quién da voz a Mufasa en la versión inglesa de El rey león de 1994?|Qui double Mufasa en anglais dans Le Roi Lion de 1994 ?|Wer spricht Mufasa im englischen Original von Der König der Löwen (1994)?|Quem dá voz a Mufasa na versão inglesa de O Rei Leão de 1994?",
  ],
  [
    "toy story director",
    d + "toy-story-film/",
    "John Lasseter|Brad Bird|Pete Docter|Andrew Stanton",
    "Chi ha diretto il primo Toy Story?|Who directed the first Toy Story film?|¿Quién dirigió la primera película de Toy Story?|Qui a réalisé le premier Toy Story ?|Wer führte beim ersten Toy Story Regie?|Quem dirigiu o primeiro Toy Story?",
  ],
  [
    "nemo animation city",
    d + "finding-nemo-film/",
    "Emeryville|Burbank|Glendale|Oakland",
    "In quale città californiana si trovano gli studi Pixar dove fu animato Alla ricerca di Nemo?|In which California city are the Pixar studios where Finding Nemo was animated?|¿En qué ciudad de California están los estudios Pixar donde se animó Buscando a Nemo?|Dans quelle ville de Californie se trouvent les studios Pixar où Le Monde de Nemo a été animé ?|In welcher kalifornischen Stadt liegen die Pixar-Studios, in denen Findet Nemo animiert wurde?|Em qual cidade da Califórnia ficam os estúdios Pixar onde Procurando Nemo foi animado?",
  ],
]);
pack(disney, "expert", [
  [
    "company founding",
    d + "walt-disney-productions/",
    "1923|1920|1926|1928",
    "In che anno Walt Disney firmò il primo contratto per produrre le Alice Comedies?|What year did Walt Disney sign the first contract to produce the Alice Comedies?|¿En qué año firmó Walt Disney el primer contrato para producir las Alice Comedies?|En quelle année Walt Disney a-t-il signé son premier contrat pour produire les Alice Comedies ?|In welchem Jahr unterschrieb Walt Disney seinen ersten Vertrag für die Alice Comedies?|Em que ano Walt Disney assinou o primeiro contrato para produzir as Alice Comedies?",
  ],
  [
    "epcot opening",
    d + "epcot/",
    "1982|1978|1984|1986",
    "In che anno aprì EPCOT Center in Florida?|What year did EPCOT Center open in Florida?|¿En qué año abrió EPCOT Center en Florida?|En quelle année EPCOT Center a-t-il ouvert en Floride ?|In welchem Jahr eröffnete das EPCOT Center in Florida?|Em que ano o EPCOT Center abriu na Flórida?",
  ],
  [
    "poppins runtime",
    d + "mary-poppins-film/",
    "139|115|128|146",
    "Quanti minuti dura Mary Poppins del 1964 secondo l’archivio Disney D23?|How many minutes long is Mary Poppins (1964) according to Disney’s D23 archive?|¿Cuántos minutos dura Mary Poppins de 1964 según el archivo D23 de Disney?|Combien de minutes dure Mary Poppins de 1964 selon les archives D23 de Disney ?|Wie viele Minuten dauert Mary Poppins (1964) laut Disneys D23-Archiv?|Quantos minutos dura Mary Poppins de 1964 segundo o arquivo D23 da Disney?",
  ],
  [
    "beauty runtime",
    d + "beauty-and-the-beast-film/",
    "84|78|91|96",
    "Secondo Disney D23, quanti minuti dura La bella e la bestia nella versione del 1991?|According to Disney D23, how many minutes long is the 1991 version of Beauty and the Beast?|Según Disney D23, ¿cuántos minutos dura la versión de 1991 de La bella y la bestia?|Selon Disney D23, combien de minutes dure la version de 1991 de La Belle et la Bête ?|Wie viele Minuten dauert die Fassung von Die Schöne und das Biest aus dem Jahr 1991 laut Disney D23?|Segundo a Disney D23, quantos minutos dura a versão de 1991 de A Bela e a Fera?",
  ],
  [
    "tokyo location",
    d + "tokyo-disneyland/",
    "Urayasu|Funabashi|Chiba|Kawasaki",
    "In quale città giapponese si trova Tokyo Disneyland?|In which Japanese city is Tokyo Disneyland actually located?|¿En qué ciudad japonesa se encuentra Tokyo Disneyland?|Dans quelle ville japonaise se trouve Tokyo Disneyland ?|In welcher japanischen Stadt liegt Tokyo Disneyland?|Em qual cidade japonesa fica a Tokyo Disneyland?",
  ],
  [
    "fantasia narrator",
    d + "fantasia-film/",
    "Deems Taylor|Orson Welles|Basil Rathbone|Walter Huston",
    "Chi è il narratore originale di Fantasia del 1940?|Who was the original narrator of Fantasia (1940)?|¿Quién fue el narrador original de Fantasía de 1940?|Qui était le narrateur original de Fantasia en 1940 ?|Wer war der Originalerzähler von Fantasia (1940)?|Quem foi o narrador original de Fantasia de 1940?",
  ],
  [
    "ariel voice",
    d + "little-mermaid-the-film/",
    "Jodi Benson|Paige O’Hara|Linda Larkin|Lea Salonga",
    "Chi dà voce ad Ariel nella versione inglese della Sirenetta del 1989?|Who voices Ariel in the English version of The Little Mermaid (1989)?|¿Quién da voz a Ariel en la versión inglesa de La sirenita de 1989?|Qui prête sa voix à Ariel en anglais dans La Petite Sirène de 1989 ?|Wer spricht Arielle in der englischen Originalfassung von 1989?|Quem dá voz a Ariel na versão inglesa de A Pequena Sereia de 1989?",
  ],
  [
    "nemo father voice",
    d + "finding-nemo-film/",
    "Albert Brooks|Billy Crystal|Tom Hanks|John Goodman",
    "Chi dà la voce al padre di Nemo nella versione inglese del film del 2003?|Who voices Nemo’s father in the English version of the 2003 film?|¿Quién da voz al padre de Nemo en la versión inglesa de la película de 2003?|Qui prête sa voix au père de Nemo en anglais dans le film de 2003 ?|Wer spricht Nemos Vater im englischen Originalfilm von 2003?|Quem dá voz ao pai de Nemo na versão inglesa do filme de 2003?",
  ],
]);
