// Treina uma rede neural e a usa para recomendar filmes
// Baseado no modelTrainingWorker.js do e-commerce (Módulo 03 da pós)

// Este arquivo é um Web Worker: roda em segundo plano, sem travar a tela durante o treino
// Ele não enxerga a página (nem variáveis, nem a tela): só conversa com ela por mensagens
// - recebe pedidos em self.onmessage
// - responde com postMessage

// Etapa 3, parte 1: a régua (makeContext)

// Reúne tudo o que as outras funções precisam para transformar filmes e usuários em números:
// limites de ano e de nota média (para normalizar) e a posição de cada gênero
// Não cria vetor nenhum: só "desenha o formulário" que o encodedMovie vai preencher
function makeContext(movies, users) {
  // Todos os anos e todas as notas médias, para achar o mínimo e o máximo
  const years = movies.map((movie) => movie.year);
  const votes = movies.map((movie) => movie.voteAverage);

  // Lista os gêneros sem repetição
  // flatMap: igual ao map, mas "achata" as listas de gêneros numa lista só
  //   [["Comedy", "Drama"], ["Drama"]] -> ["Comedy", "Drama", "Drama"]
  // O Set descarta os repetidos, como na pós
  const genres = [...new Set(movies.flatMap((movie) => movie.genres))];

  // Dá uma posição a cada gênero: { Comedy: 0, Drama: 1, ... }
  // Esse número é a casa do vetor que acende quando o filme tem o gênero
  const genresIndex = Object.fromEntries(
    genres.map((genre, index) => [genre, index]),
  );

  return {
    movies,
    users,
    genresIndex,
    minYear: Math.min(...years),
    maxYear: Math.max(...years),
    minVote: Math.min(...votes),
    maxVote: Math.max(...votes),
    numGenres: genres.length,
    // Tamanho do vetor de um filme (quantas casas, não valores):
    // 1 casa para o ano + 1 casa para a nota + 1 casa por gênero
    // Com a amostra atual: 2 + 17 = 19 casas
    dimensions: 2 + genres.length,
  };
}
