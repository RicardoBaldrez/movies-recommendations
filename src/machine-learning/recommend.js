import { tf } from "./tf.js";
import { encodeMovie, encodeUser } from "./encoders.js";

// Recomenda filmes para UM usuário com a rede já treinada
// Pergunta à rede a chance de ele gostar de cada filme que ainda NÃO avaliou
// e devolve os "limit" de maior chance, no formato { id, title, year, genres, score }
// (score = a chance, de 0 a 1)
export function recommend(user, context, model, limit = 10) {
  const userVector = encodeUser(user, context);

  // Filmes que ele já avaliou (gostando ou não) ficam de fora: ele já assistiu
  const seenIds = new Set(user.ratings.map((movie) => movie.id));
  const candidates = context.movies.filter((movie) => !seenIds.has(movie.id));

  // Mesmo formato de input do treino: usuário + filme, 38 casas
  const inputs = candidates.map((movie) => [...userVector, ...encodeMovie(movie, context)]);

  // tidy libera os tensores criados aqui dentro; dataSync devolve os números como lista comum
  const scores = tf.tidy(() => model.predict(tf.tensor2d(inputs)).dataSync());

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
