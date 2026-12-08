// Treina uma rede neural e a usa para recomendar filmes
// Baseado no modelTrainingWorker.js do e-commerce (Módulo 03 da pós)

// Este arquivo é um Web Worker: roda em segundo plano, sem travar a tela durante o treino
// Ele não enxerga a página (nem variáveis, nem a tela): só conversa com ela por mensagens
// - recebe pedidos em self.onmessage
// - responde com postMessage

// Etapa 3, parte 1: a régua (makeContext)
// Etapa 3, parte 2: transformar filmes e usuários em vetores (começa pelo TensorFlow.js abaixo)

// Etapa 3.2, passo 1: trazer o TensorFlow.js para dentro do worker
// import só funciona aqui porque o worker foi criado com { type: "module" } (passo 1 do worker)
// O endereço é de uma CDN: o navegador baixa a biblioteca da internet, sem npm install
// "/+esm" pede a versão no formato de módulo (a que aceita import)
// O número da versão fica fixo para o projeto não mudar sozinho quando sair uma versão nova
// "* as tf" junta tudo o que a biblioteca oferece num objeto só, chamado tf (tf.tensor, tf.sequential...)
import * as tf from "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/+esm";

// Exemplo provisório, só para ver o que o TensorFlow faz: um tensor é a "caixa de números" que ele entende
// Sai daqui quando o encodeMovie estiver pronto
console.log("[WORKER] TensorFlow.js versão", tf.version.tfjs);
tf.tensor([[1994, 8.2], [1995, 6.9]]).print();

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

// Etapa 3.2, passo 2: transforma UM filme em um vetor (lista de números), seguindo a régua (context)
//
// O que cada casa do vetor guarda (19 casas com a amostra atual):
// | Casa(s)  | Campo           | Valor                                                  |
// |----------|-----------------|--------------------------------------------------------|
// | 0        | ano             | 0 a 1 (0 = filme mais antigo, 1 = mais novo)           |
// | 1        | nota média      | 0 a 1 (0 = menor nota da amostra, 1 = maior)           |
// | 2 a 18   | gêneros         | 1 se o filme tem o gênero, 0 se não tem                |
// |          |                 | a ordem dos gêneros é a do context.genresIndex         |
function encodeMovie(movie, context) {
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
const LIKE_RATING = 4;

// Etapa 3.2, passo 3: transforma UM usuário em um vetor, seguindo a mesma régua (context)
// O usuário vira a MÉDIA dos vetores dos filmes de que ele gostou (nota >= LIKE_RATING)
// Por isso o vetor do usuário tem as mesmas 19 casas do filme, na mesma ordem:
// | Casa(s)  | Campo           | Valor                                                       |
// |----------|-----------------|-------------------------------------------------------------|
// | 0        | ano             | 0 a 1: média dos anos (perto de 1 = prefere filmes novos)   |
// | 1        | nota média      | 0 a 1: média das notas (perto de 1 = prefere bem avaliados) |
// | 2 a 18   | gêneros         | 0 a 1: fração dos filmes curtidos que têm o gênero          |
// |          |                 | (0.6 em Drama = 60% dos filmes que ele curtiu são Drama)    |
function encodeUser(user, context) {
  // Só os filmes de que ele gostou, já transformados em vetor pelo encodeMovie
  const likedVectors = user.ratings
    .filter((movie) => movie.rating >= LIKE_RATING)
    .map((movie) => encodeMovie(movie, context));

  // Média casa por casa: soma a casa i de todos os vetores e divide pela quantidade de vetores
  return likedVectors[0].map(
    (_, i) => likedVectors.reduce((sum, vector) => sum + vector[i], 0) / likedVectors.length,
  );
}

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
function createTrainingData(context) {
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

// Etapa 4, passo 3: cria a rede neural (só a estrutura; o treino vem depois)
// A rede é uma sequência de camadas: os números entram pela primeira e a resposta sai pela última
//
// | Camada    | Neurônios | Ativação | Papel                                                        |
// |-----------|-----------|----------|--------------------------------------------------------------|
// | entrada   | 38        | -        | recebe uma linha do inputs (usuário + filme)                 |
// | oculta 1  | 128       | relu     | combina as 38 casas e encontra padrões                       |
// | oculta 2  | 64        | relu     | combina os padrões da camada anterior em padrões maiores     |
// | oculta 3  | 32        | relu     | resume tudo antes da resposta                                |
// | saída     | 1         | sigmoid  | a chance de o usuário gostar do filme, de 0 a 1              |
function createModel(inputSize) {
  // sequential: as camadas ficam empilhadas, uma passando o resultado para a próxima
  const model = tf.sequential();

  // dense: cada neurônio olha para TODOS os valores da camada anterior
  // inputShape (só na primeira camada): quantas casas cada exemplo tem (38)
  // relu: deixa passar só os valores positivos (os negativos viram 0); é o padrão nas camadas ocultas
  model.add(tf.layers.dense({ inputShape: [inputSize], units: 128, activation: "relu" }));
  model.add(tf.layers.dense({ units: 64, activation: "relu" }));
  model.add(tf.layers.dense({ units: 32, activation: "relu" }));

  // sigmoid: espreme qualquer número para ficar entre 0 e 1, como o label (0 = não gostou, 1 = gostou)
  model.add(tf.layers.dense({ units: 1, activation: "sigmoid" }));

  // compile: define COMO a rede vai aprender
  // - optimizer "adam": a forma de ajustar a rede a cada erro (o mesmo da pós)
  // - loss "binaryCrossentropy": a medida do erro quando a resposta é sim/não (1 ou 0)
  // - metrics "accuracy": mostra a porcentagem de acertos durante o treino
  model.compile({
    optimizer: tf.train.adam(0.01),
    loss: "binaryCrossentropy",
    metrics: ["accuracy"],
  });

  return model;
}

// Etapa 4, passo 4: treina a rede com os exemplos (é aqui que ela aprende)
// "async" porque o treino demora: o await espera ele terminar sem travar o worker
//
// | Opção           | Valor | O que significa                                                     |
// |-----------------|-------|---------------------------------------------------------------------|
// | epochs          | 10    | quantas vezes a rede passa pelos 14.687 exemplos                    |
// | batchSize       | 32    | quantos exemplos ela vê antes de ajustar os pesos                   |
// | shuffle         | true  | embaralha os exemplos a cada época (não decora a ordem)             |
// | validationSplit | 0.2   | separa 20% dos exemplos para PROVA: a rede não treina com eles,     |
// |                 |       | só é testada; se acertar bem no treino e mal na prova, decorou      |
async function trainModel(model, { inputs, labels }) {
  // Converte as tabelas (arrays de arrays) em tensores: o formato que a rede consome
  // tensor2d = tabela de 2 dimensões: [14687 linhas, 38 colunas] e [14687 linhas, 1 coluna]
  const xs = tf.tensor2d(inputs);
  const ys = tf.tensor2d(labels);

  const epochs = 10;

  await model.fit(xs, ys, {
    epochs,
    batchSize: 32,
    shuffle: true,
    validationSplit: 0.2,
    callbacks: {
      // O TensorFlow chama esta função sozinho no fim de cada época
      // logs traz as notas da época: loss/acc (treino) e val_loss/val_acc (prova)
      onEpochEnd: (epoch, logs) => {
        // Avisa a página do progresso, com um type novo: "progress"
        postMessage({
          type: "progress",
          epoch: epoch + 1, // o TensorFlow conta a partir de 0; para a gente, a primeira é a 1
          epochs,
          loss: logs.loss,
          accuracy: logs.acc,
          valLoss: logs.val_loss,
          valAccuracy: logs.val_acc,
        });
      },
    },
  });

  // Tensores ficam fora da memória normal do JavaScript: precisam ser liberados à mão
  xs.dispose();
  ys.dispose();
}

// Passo 6: um "cardápio" que liga cada action à função que deve rodar (mesmo padrão da pós)
// A chave é o nome da action; o valor é a função que recebe os dados (o "data" do passo 5)
// Para criar um pedido novo no futuro (ex.: treinar), basta acrescentar uma linha aqui
const handlers = {
  // Passo 8: { movies } na entrada já desestrutura o data, pegando só os filmes
  //   (é o mesmo que receber data e escrever const movies = data.movies)
  // Etapa 4, passo 1: agora pega também os usuários ({ movies, users })
  // Etapa 4, passo 4: "async" porque agora o handler espera (await) o treino terminar
  context: async ({ movies, users }) => {
    console.log("[WORKER] executando a action context com", movies.length, "filmes e", users.length, "usuários");
    // Monta a régua com os filmes e os usuários recebidos
    const context = makeContext(movies, users);
    console.log("[WORKER] régua pronta:", context);

    // Testes provisórios: mostram o vetor do primeiro filme e do primeiro usuário
    console.log("[WORKER] primeiro filme virou:", encodeMovie(movies[0], context));
    console.log("[WORKER] primeiro usuário virou:", encodeUser(users[0], context));

    // Teste provisório: quantos exemplos saíram, quantos são "gostou" e como fica o primeiro
    const { inputs, labels } = createTrainingData(context);
    const liked = labels.filter(([label]) => label === 1).length;
    console.log("[WORKER] exemplos de treino:", inputs.length, "| gostou:", liked, "| não gostou:", inputs.length - liked);
    console.log("[WORKER] primeiro exemplo:", inputs[0], "-> label", labels[0]);

    // Teste provisório: cria a rede e mostra o resumo das camadas no console
    // inputs[0].length = 38 (o tamanho de cada exemplo)
    const model = createModel(inputs[0].length);
    model.summary();

    // Teste provisório: treina a rede; o progresso chega na página como type "progress"
    console.log("[WORKER] começando o treino...");
    await trainModel(model, { inputs, labels });
    console.log("[WORKER] treino terminado");

    // Passo 9: DEVOLVE a régua para a página
    // Aqui dentro, postMessage (sem "worker." na frente) é o do próprio worker: manda para quem o criou
    // "type" etiqueta a resposta, assim como "action" etiqueta o pedido:
    //   a página olha o type para saber que tipo de resposta chegou
    postMessage({ type: "context", context });
  },
};

// Passo 4: o worker OUVE os pedidos da página
// "self" é o próprio worker (aqui dentro não existe window nem document: ele não enxerga a página)
// O navegador chama esta função sozinho toda vez que a página faz worker.postMessage(...)
// "e" é o envelope; o objeto que a página mandou ({ action: "context" }) chega em e.data
self.onmessage = (e) => {
  // Passo 5: separar O QUE FAZER (action) dos DADOS para fazer (o resto)
  // Desestruturação: tira o campo action de dentro do e.data e guarda numa variável
  // ...data ("rest") junta todo o resto do objeto: hoje vem vazio {}, depois virá { movies }
  const { action, ...data } = e.data;
  console.log("[WORKER] action:", action, "| dados:", data);

  // Passo 6: procura a action no cardápio e, se existir, chama a função passando os dados
  // handlers[action] com colchetes = busca pela chave guardada na variável (aqui, handlers["context"])
  // O if protege contra uma action que não existe: sem ele, chamar undefined(data) daria erro
  if (handlers[action]) handlers[action](data);
};
