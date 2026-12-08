// Prepara os dados do projeto: lê os CSVs do Kaggle e gera data/movies.json e data/users.json
// Roda no Node (não no navegador): npm run prepare-data
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

// Tamanho da amostra: mais filmes e usuários = treino mais lento
const TOP_MOVIES = 100; // fica só com os 100 filmes que receberam mais notas
const MIN_LIKES = 10; // fica só com quem gostou de pelo menos 10 desses filmes
const LIKE_RATING = 4; // nota a partir da qual consideramos "gostou"

const RAW_DIR = "dados-kaggle";
const OUT_DIR = "data";

// ---------------------------------------------------------------------------
// Leitor de CSV
// ---------------------------------------------------------------------------

// Transforma o texto de um CSV em uma lista de objetos: [{ coluna: valor, ... }, ...]
// Não dá para usar split(',') e split('\n'): textos entre aspas podem ter vírgulas e quebras de linha
// Por isso lê letra por letra, lembrando se está dentro de aspas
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
// Isso não é JSON válido: trocando ' por " o JSON.parse funciona. Ficam só os nomes
function parseGenres(text) {
  return JSON.parse(text.replaceAll("'", '"')).map((genre) => genre.name);
}

// Transforma uma linha do movies_metadata.csv em um filme limpo,
// ou devolve null se a linha não serve
function toMovie(row) {
  // Algumas linhas do CSV vêm quebradas: o id precisa ser só número
  if (!/^\d+$/.test(row.id)) return null;

  // No CSV tudo é texto: "7.7" precisa virar 7.7
  const voteCount = Number(row.vote_count);
  const voteAverage = Number(row.vote_average);
  // release_date vem como "1995-10-30": só o ano interessa
  const year = Number(row.release_date?.slice(0, 4));

  // Sem ano ou sem votos, descarta (vote_average 0.0 sem votos = "ninguém votou", não "filme ruim")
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
  // O CSV tem ids repetidos: fica com o primeiro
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
const topMovieIdsSet = new Set(topMovieIds);
const movies = topMovieIds.map((id) => moviesById[id]);

// 5. Usuários, cada um com as notas que deu a esses 100 filmes
//    Cada nota guarda o filme inteiro mais a nota dada
const ratingsByUser = {};
ratings
  .filter(({ movie }) => topMovieIdsSet.has(movie.id))
  .forEach(({ userId, movie, rating }) => {
    ratingsByUser[userId] ??= [];
    ratingsByUser[userId].push({ ...movie, rating });
  });

const users = Object.entries(ratingsByUser)
  .map(([id, userRatings]) => ({
    id: Number(id),
    // O dataset não tem nome, só o número do usuário
    name: `Usuário ${id}`,
    // Da maior nota para a menor
    ratings: userRatings.sort((a, b) => b.rating - a.rating),
  }))
  // Só quem gostou de pelo menos 10 filmes: com poucos, a média não representa um gosto
  .filter((user) => {
    const likes = user.ratings.filter((movie) => movie.rating >= LIKE_RATING);
    return likes.length >= MIN_LIKES;
  });

// 6. Grava os JSONs (com recuo, para ler fácil)
mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(`${OUT_DIR}/movies.json`, JSON.stringify(movies, null, 2));
writeFileSync(`${OUT_DIR}/users.json`, JSON.stringify(users, null, 2));

// ---------------------------------------------------------------------------
// Resumo no terminal, para conferir os números
// ---------------------------------------------------------------------------

// Cada nota vira um exemplo de treino (createTrainingData)
const examples = users.reduce((total, user) => total + user.ratings.length, 0);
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
