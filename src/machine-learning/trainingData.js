import { encodeMovie, encodeUser, LIKE_RATING } from "./encoders.js";

// Monta os exemplos do treino: cada nota dada por um usuário vira UM exemplo
//
// inputs: uma linha por exemplo, 38 casas
// | Casa(s)  | Origem      | Campo                                       |
// |----------|-------------|---------------------------------------------|
// | 0 a 18   | encodeUser  | o usuário                                   |
// | 19 a 37  | encodeMovie | o filme (mesma tabela, deslocada em 19)     |
//
// labels: uma linha por exemplo, 1 casa
// | Casa     | Valor                                                    |
// |----------|----------------------------------------------------------|
// | 0        | 1 se o usuário gostou (nota >= LIKE_RATING), 0 se não    |
export function createTrainingData(context) {
  const inputs = [];
  const labels = [];

  context.users.forEach((user) => {
    // O vetor do usuário é o mesmo para todos os filmes dele: calcula uma vez só
    const userVector = encodeUser(user, context);

    user.ratings.forEach((movie) => {
      inputs.push([...userVector, ...encodeMovie(movie, context)]);
      labels.push([movie.rating >= LIKE_RATING ? 1 : 0]);
    });
  });

  return { inputs, labels };
}
