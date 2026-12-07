// Prepara os dados do projeto: lê os CSVs do Kaggle e gera data/movies.json e data/users.json
// Roda no Node, não no navegador. Comando (na raiz do projeto): npm run prepare-data
// No e-commerce, products.json e users.json foram escritos à mão; aqui são milhares de linhas,
// então este script faz esse trabalho

// readFileSync / writeFileSync: ler e gravar arquivos; mkdirSync: criar pasta
// Vêm prontos com o Node, então não precisamos instalar nada
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

// Tamanho da amostra (decidido na etapa 1)
// Mudar estes números muda o tamanho do treino: mais filmes e usuários = treino mais lento
const TOP_MOVIES = 100; // fica só com os 100 filmes que receberam mais notas
const MIN_LIKES = 10; // fica só com quem gostou de pelo menos 10 desses filmes
const LIKE_RATING = 4; // nota a partir da qual consideramos "gostou"

// Onde estão os CSVs e onde gravar os JSONs (caminhos a partir da raiz do projeto)
const RAW_DIR = "dados-kaggle";
const OUT_DIR = "data";

// ---------------------------------------------------------------------------
// Leitor de CSV
// ---------------------------------------------------------------------------

// Transforma o texto de um CSV em uma lista de objetos: [{ coluna: valor, ... }, ...]
// Por que não usar split(',') e split('\n')? Porque textos entre aspas podem ter
// vírgulas e quebras de linha (armadilhas 1 e 2 da etapa 1)
// A ideia: ler letra por letra, lembrando só de uma coisa: "estou dentro de aspas?"
function parseCSV(text) {
  const rows = []; // todas as linhas já separadas em colunas
  let row = []; // colunas da linha atual
  let field = ""; // texto da coluna atual
  let insideQuotes = false; // estamos dentro de um texto entre aspas?

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    // Dentro de aspas: tudo é texto, até a aspa que fecha
    if (insideQuotes) {
      if (char !== '"') {
        field += char; // vírgula e quebra de linha entram aqui como texto comum
      } else if (text[i + 1] === '"') {
        // Duas aspas seguidas ("") dentro de um texto = uma aspa de verdade no texto
        field += '"';
        i++; // pula a segunda aspa
      } else {
        insideQuotes = false; // era a aspa que fecha o texto
      }
      continue;
    }

    // Fora de aspas: vírgula e quebra de linha são separadores
    if (char === '"' && field === "") {
      insideQuotes = true; // aspa no começo da coluna: começa um texto protegido
    } else if (char === ",") {
      row.push(field); // acabou a coluna
      field = "";
    } else if (char === "\n") {
      row.push(field); // acabou a coluna e também a linha
      rows.push(row);
      row = [];
      field = "";
    } else if (char !== "\r") {
      // "\r" é ignorado: alguns arquivos usam "\r\n" para quebrar linha (padrão do Windows)
      field += char;
    }
  }

  // A última linha pode não terminar com quebra de linha
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }

  // A primeira linha é o cabeçalho, com o nome das colunas
  // Cada linha seguinte vira um objeto: { userId: "1", movieId: "31", ... }
  const [header, ...lines] = rows;
  return lines.map((columns) =>
    Object.fromEntries(header.map((name, index) => [name, columns[index]])),
  );
}

// Lê um CSV da pasta dos dados originais
const readCSV = (fileName) =>
  parseCSV(readFileSync(`${RAW_DIR}/${fileName}`, "utf-8"));

// ---------------------------------------------------------------------------
// Limpeza de um filme
// ---------------------------------------------------------------------------

// Os gêneros vêm como texto, com aspas simples: "[{'id': 16, 'name': 'Animation'}, ...]"
// Isso não é JSON válido (armadilha 2 dos valores); trocamos ' por " e aí o JSON.parse funciona
// No fim, ficamos só com os nomes: ["Animation", "Comedy", "Family"]
function parseGenres(text) {
  return JSON.parse(text.replaceAll("'", '"')).map((genre) => genre.name);
}

// Transforma uma linha do movies_metadata.csv em um filme limpo,
// ou devolve null se a linha não serve
function toMovie(row) {
  // Linha estragada (armadilha 3 da leitura): o id precisa ser só número
  if (!/^\d+$/.test(row.id)) return null;

  // No CSV tudo é texto: "7.7" precisa virar 7.7 (armadilha 1 dos valores)
  // Number("") dá 0 e Number(undefined) dá NaN; os dois são "falsos" no if abaixo
  const voteCount = Number(row.vote_count);
  const voteAverage = Number(row.vote_average);
  // release_date vem como "1995-10-30"; só os 4 primeiros caracteres interessam: o ano
  const year = Number(row.release_date?.slice(0, 4));

  // Sem ano ou sem votos, descarta (armadilha 3 dos valores)
  // Sem votos, o vote_average 0.0 quer dizer "ninguém votou", e não "filme ruim"
  if (!year || !voteCount) return null;

  return {
    id: Number(row.id),
    title: row.title,
    genres: parseGenres(row.genres),
    year,
    voteAverage,
  };
}

// ---------------------------------------------------------------------------
// Passo a passo
// ---------------------------------------------------------------------------

// 1. Tradutor: movieId (MovieLens, usado nas notas) -> tmdbId (TMDB, usado nos filmes)
//    Resultado: { "31": 9909, "1": 862, ... }
//    Alguns filmes não têm tmdbId; esses ficam de fora
const links = readCSV("links_small.csv");
const tmdbIdByMovieId = Object.fromEntries(
  links.filter((link) => link.tmdbId).map((link) => [link.movieId, Number(link.tmdbId)]),
);

// 2. Filmes limpos, guardados pelo id do TMDB: { 862: { title: "Toy Story", ... }, ... }
const metadata = readCSV("movies_metadata.csv");
const moviesById = {};
metadata.forEach((row) => {
  const movie = toMovie(row);
  // Id repetido (armadilha 4 dos valores): fica com o primeiro que aparecer
  if (movie && !moviesById[movie.id]) moviesById[movie.id] = movie;
});

// 3. Notas, já com o filme traduzido pelo tradutor
//    Uma nota cujo filme não existe em moviesById (sem tradução ou descartado) fica de fora
const ratingsCSV = readCSV("ratings_small.csv");
const ratings = ratingsCSV
  .map((row) => ({
    userId: Number(row.userId),
    movie: moviesById[tmdbIdByMovieId[row.movieId]],
    rating: Number(row.rating),
  }))
  .filter((rating) => rating.movie);

// 4. Os 100 filmes que receberam mais notas
//    Conta as notas de cada filme, ordena da maior contagem para a menor e pega os primeiros
const ratingsCountByMovie = {};
ratings.forEach(({ movie }) => {
  ratingsCountByMovie[movie.id] = (ratingsCountByMovie[movie.id] || 0) + 1;
});
const topMovieIds = Object.entries(ratingsCountByMovie)
  .sort((a, b) => b[1] - a[1])
  .slice(0, TOP_MOVIES)
  .map(([id]) => Number(id));
// Set: lista que responde rápido à pergunta "este id está aqui?"
const topMovieIdsSet = new Set(topMovieIds);
// A lista final de filmes, do mais avaliado para o menos avaliado
const movies = topMovieIds.map((id) => moviesById[id]);

// 5. Usuários, cada um com as notas que deu a esses 100 filmes
//    Mesmo formato do e-commerce: lá cada compra guardava o produto inteiro (purchases);
//    aqui cada nota guarda o filme inteiro mais a nota dada (ratings)
const ratingsByUser = {};
ratings
  .filter(({ movie }) => topMovieIdsSet.has(movie.id))
  .forEach(({ userId, movie, rating }) => {
    ratingsByUser[userId] ??= []; // cria a lista na primeira nota do usuário
    ratingsByUser[userId].push({ ...movie, rating });
  });

const users = Object.entries(ratingsByUser)
  .map(([id, userRatings]) => ({
    id: Number(id),
    // O dataset não tem nome, só o número do usuário
    name: `Usuário ${id}`,
    // Da maior nota para a menor, como na lista "O que ele assistiu" da tela
    ratings: userRatings.sort((a, b) => b.rating - a.rating),
  }))
  // Só quem gostou de pelo menos 10 filmes: com poucos, a média não representa um gosto
  .filter((user) => {
    const likes = user.ratings.filter((movie) => movie.rating >= LIKE_RATING);
    return likes.length >= MIN_LIKES;
  });

// 6. Grava os JSONs
//    JSON.stringify(dados, null, 2): transforma em texto com 2 espaços de recuo, para ler fácil
mkdirSync(OUT_DIR, { recursive: true }); // cria a pasta data/ se ainda não existir
writeFileSync(`${OUT_DIR}/movies.json`, JSON.stringify(movies, null, 2));
writeFileSync(`${OUT_DIR}/users.json`, JSON.stringify(users, null, 2));

// ---------------------------------------------------------------------------
// Resumo no terminal, para conferir os números
// ---------------------------------------------------------------------------

// Cada usuário vira um exemplo de treino para cada filme (igual ao createTrainingData da pós)
const examples = users.length * movies.length;
const likes = users.reduce(
  (total, user) => total + user.ratings.filter((m) => m.rating >= LIKE_RATING).length,
  0,
);

console.log("Leitura dos CSVs");
console.log(`  links_small:     ${links.length} linhas`);
console.log(`  movies_metadata: ${metadata.length} linhas (o esperado são 45466)`);
console.log(`  ratings_small:   ${ratingsCSV.length} notas`);
console.log("Limpeza e junção");
console.log(`  filmes válidos:  ${Object.keys(moviesById).length}`);
console.log(`  notas com filme: ${ratings.length} (descartadas: ${ratingsCSV.length - ratings.length})`);
console.log("Amostra gravada em data/");
console.log(`  filmes:   ${movies.length}`);
console.log(`  usuários: ${users.length}`);
console.log(`  exemplos de treino: ${examples} (${((100 * likes) / examples).toFixed(1)}% de "gostou")`);
