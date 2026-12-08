// Etapa 3.2, passo 2: transforma UM filme em um vetor (lista de números), seguindo a régua (context)
//
// O que cada casa do vetor guarda (19 casas com a amostra atual):
// | Casa(s)  | Campo           | Valor                                                  |
// |----------|-----------------|--------------------------------------------------------|
// | 0        | ano             | 0 a 1 (0 = filme mais antigo, 1 = mais novo)           |
// | 1        | nota média      | 0 a 1 (0 = menor nota da amostra, 1 = maior)           |
// | 2 a 18   | gêneros         | 1 se o filme tem o gênero, 0 se não tem                |
// |          |                 | a ordem dos gêneros é a do context.genresIndex         |
export function encodeMovie(movie, context) {
  // Normalizar: (valor - mínimo) / (máximo - mínimo) -> fica entre 0 e 1
  const year = (movie.year - context.minYear) / (context.maxYear - context.minYear);
  const vote = (movie.voteAverage - context.minVote) / (context.maxVote - context.minVote);

  // Começa com todos os gêneros "apagados" (0) e acende (1) os que o filme tem
  const genres = new Array(context.numGenres).fill(0);
  movie.genres.forEach((genre) => {
    genres[context.genresIndex[genre]] = 1;
  });

  // Junta tudo na ordem da tabela acima: [ano, nota, ...gêneros]
  return [year, vote, ...genres];
}

// Nota a partir da qual consideramos que o usuário "gostou" do filme (a mesma do prepare-data.js)
export const LIKE_RATING = 4;

// Etapa 3.2, passo 3: transforma UM usuário em um vetor, seguindo a mesma régua (context)
// O usuário vira a MÉDIA dos vetores dos filmes de que ele gostou (nota >= LIKE_RATING)
// Por isso o vetor do usuário tem as mesmas 19 casas do filme, na mesma ordem:
// | Casa(s)  | Campo           | Valor                                                       |
// |----------|-----------------|-------------------------------------------------------------|
// | 0        | ano             | 0 a 1: média dos anos (perto de 1 = prefere filmes novos)   |
// | 1        | nota média      | 0 a 1: média das notas (perto de 1 = prefere bem avaliados) |
// | 2 a 18   | gêneros         | 0 a 1: fração dos filmes curtidos que têm o gênero          |
// |          |                 | (0.6 em Drama = 60% dos filmes que ele curtiu são Drama)    |
export function encodeUser(user, context) {
  // Só os filmes de que ele gostou, já transformados em vetor pelo encodeMovie
  const likedVectors = user.ratings
    .filter((movie) => movie.rating >= LIKE_RATING)
    .map((movie) => encodeMovie(movie, context));

  // Média casa por casa: soma a casa i de todos os vetores e divide pela quantidade de vetores
  return likedVectors[0].map(
    (_, i) => likedVectors.reduce((sum, vector) => sum + vector[i], 0) / likedVectors.length,
  );
}
