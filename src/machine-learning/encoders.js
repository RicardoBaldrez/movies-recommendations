// Nota a partir da qual o usuário "gostou" do filme (a mesma do prepare-data.js)
export const LIKE_RATING = 4;

// Transforma UM filme em vetor
// | Casa(s)  | Campo      | Valor                                              |
// |----------|------------|----------------------------------------------------|
// | 0        | ano        | 0 a 1 (0 = filme mais antigo, 1 = mais novo)       |
// | 1        | nota média | 0 a 1 (0 = menor nota da amostra, 1 = maior)       |
// | 2 a 18   | gêneros    | 1 se o filme tem o gênero, 0 se não tem            |
// |          |            | (na ordem do context.genresIndex)                  |
export function encodeMovie(movie, context) {
  // Normalização: (valor - mínimo) / (máximo - mínimo)
  const year = (movie.year - context.minYear) / (context.maxYear - context.minYear);
  const vote = (movie.voteAverage - context.minVote) / (context.maxVote - context.minVote);

  const genres = new Array(context.numGenres).fill(0);
  movie.genres.forEach((genre) => {
    genres[context.genresIndex[genre]] = 1;
  });

  return [year, vote, ...genres];
}

// Transforma UM usuário em vetor: a MÉDIA dos vetores dos filmes de que ele gostou
// Mesmas casas do filme, na mesma ordem:
// | Casa(s)  | Campo      | Valor                                                       |
// |----------|------------|-------------------------------------------------------------|
// | 0        | ano        | 0 a 1: média dos anos (perto de 1 = prefere filmes novos)   |
// | 1        | nota média | 0 a 1: média das notas (perto de 1 = prefere bem avaliados) |
// | 2 a 18   | gêneros    | 0 a 1: fração dos filmes curtidos que têm o gênero          |
// |          |            | (0.6 em Drama = 60% dos filmes que ele curtiu são Drama)    |
export function encodeUser(user, context) {
  const likedVectors = user.ratings
    .filter((movie) => movie.rating >= LIKE_RATING)
    .map((movie) => encodeMovie(movie, context));

  // Média casa por casa
  return likedVectors[0].map(
    (_, i) => likedVectors.reduce((sum, vector) => sum + vector[i], 0) / likedVectors.length,
  );
}
