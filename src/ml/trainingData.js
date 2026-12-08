import { encodeMovie, encodeUser, LIKE_RATING } from "./encoders.js";

// Etapa 4, passo 2: monta os exemplos que a rede vai estudar no treino
// Cada nota dada por um usuário vira UM exemplo: a dupla (usuário, filme) e a resposta certa
//
// inputs: uma linha por exemplo, com 38 casas (o vetor do usuário seguido do vetor do filme):
// | Casa(s)  | Origem          | Campo                                                   |
// |----------|-----------------|---------------------------------------------------------|
// | 0 a 18   | encodeUser      | o usuário (mesma tabela do encodeUser)                  |
// | 19 a 37  | encodeMovie     | o filme (mesma tabela do encodeMovie, deslocada em 19)  |
//
// labels: uma linha por exemplo, com 1 casa: a resposta que a rede deve aprender a dar
// | Casa     | Valor                                                                      |
// |----------|----------------------------------------------------------------------------|
// | 0        | 1 se o usuário gostou (nota >= LIKE_RATING), 0 se não gostou               |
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

  // Arrays de arrays (tabelas): é o formato que o tf.tensor2d vai receber no treino
  return { inputs, labels };
}
