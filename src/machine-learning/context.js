// A "régua": tudo o que os encoders precisam para transformar filmes e usuários em números
// (limites para normalizar ano e nota, e a posição de cada gênero no vetor)
export function makeContext(movies, users) {
  const years = movies.map((movie) => movie.year);
  const votes = movies.map((movie) => movie.voteAverage);

  const genres = [...new Set(movies.flatMap((movie) => movie.genres))];

  // Posição de cada gênero no vetor: { Comedy: 0, Drama: 1, ... }
  const genresIndex = Object.fromEntries(genres.map((genre, index) => [genre, index]));

  return {
    movies,
    users,
    genresIndex,
    minYear: Math.min(...years),
    maxYear: Math.max(...years),
    minVote: Math.min(...votes),
    maxVote: Math.max(...votes),
    numGenres: genres.length,
    // Casas do vetor de um filme: ano + nota + 1 por gênero (2 + 17 = 19 na amostra atual)
    dimensions: 2 + genres.length,
  };
}
