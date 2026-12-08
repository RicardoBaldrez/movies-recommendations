import { tf } from "./tf.js";
import { encodeMovie, encodeUser } from "./encoders.js";

// Etapa 5, passo 1: recomenda filmes para UM usuário, usando a régua e a rede já treinadas
// Para cada filme que ele AINDA NÃO avaliou, monta o mesmo input do treino (usuário + filme, 38 casas)
// e pergunta à rede: "qual a chance de ele gostar?". Devolve os de maior chance.
//
// Cada recomendação devolvida:
// | Campo  | Valor                                                     |
// |--------|-----------------------------------------------------------|
// | id     | id do filme (o mesmo do movies.json)                      |
// | title  | título do filme                                           |
// | year   | ano                                                       |
// | genres | gêneros                                                   |
// | score  | 0 a 1: a chance de o usuário gostar, segundo a rede       |
export function recommend(user, context, model, limit = 10) {
  // O vetor do usuário (19 casas), igual ao do treino
  const userVector = encodeUser(user, context);

  // Os filmes que ele já avaliou (gostando ou não) não entram: ele já assistiu
  // Set: uma lista sem repetição que responde rápido "esse id está aqui?" (has)
  const seenIds = new Set(user.ratings.map((movie) => movie.id));
  const candidates = context.movies.filter((movie) => !seenIds.has(movie.id));

  // Um input por filme candidato: [...usuário, ...filme], 38 casas, como no createTrainingData
  const inputs = candidates.map((movie) => [...userVector, ...encodeMovie(movie, context)]);

  // predict: a rede responde uma chance (0 a 1) para cada linha do input
  // tf.tidy libera sozinho os tensores criados aqui dentro (o mesmo papel do dispose do treino)
  // dataSync tira os números de dentro do tensor e devolve uma lista comum do JavaScript
  const scores = tf.tidy(() => model.predict(tf.tensor2d(inputs)).dataSync());

  // Junta cada filme com a sua chance, ordena da maior para a menor e fica com os "limit" primeiros
  return candidates
    .map((movie, i) => ({
      id: movie.id,
      title: movie.title,
      year: movie.year,
      genres: movie.genres,
      score: scores[i],
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
