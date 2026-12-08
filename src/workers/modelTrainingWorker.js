// Treina uma rede neural e a usa para recomendar filmes
// Baseado no modelTrainingWorker.js do e-commerce (Módulo 03 da pós)

// Este arquivo é um Web Worker: roda em segundo plano, sem travar a tela durante o treino
// Ele não enxerga a página (nem variáveis, nem a tela): só conversa com ela por mensagens
// - recebe pedidos em self.onmessage
// - responde com postMessage

// As funções ficam em src/ml, uma responsabilidade por arquivo; aqui só os pedidos e as respostas
// import só funciona aqui porque o worker foi criado com { type: "module" } (passo 1 do worker)
import { makeContext } from "../ml/context.js";
import { createTrainingData } from "../ml/trainingData.js";
import { createModel, trainModel } from "../ml/model.js";
import { recommend } from "../ml/recommend.js";

// Passo 6: um "cardápio" que liga cada action à função que deve rodar (mesmo padrão da pós)
// A chave é o nome da action; o valor é a função que recebe os dados (o "data" do passo 5)
// Para criar um pedido novo no futuro (ex.: treinar), basta acrescentar uma linha aqui
// Etapa 4, passo 5: a régua e a rede treinada ficam guardadas aqui, fora dos handlers
// Assim elas continuam existindo depois que o treino termina, e a action "recommend" (etapa 5)
// vai poder usar as duas sem treinar de novo
// "let" porque começam vazias (null) e só ganham valor quando o treino acontece
let context = null;
let model = null;

const handlers = {
  // Etapa 4, passo 5: a action "train" substitui a "context" de teste
  // { movies, users } na entrada desestrutura o data (o mesmo que const movies = data.movies...)
  // "async" porque o handler espera (await) o treino terminar
  train: async ({ movies, users }) => {
    console.log("[WORKER] treinando com", movies.length, "filmes e", users.length, "usuários");

    // 1. A régua (makeContext)
    context = makeContext(movies, users);

    // 2. Os exemplos: pares usuário+filme (38 casas) e a resposta certa (label)
    const trainingData = createTrainingData(context);

    // 3. A rede, com a entrada do tamanho de cada exemplo (38)
    model = createModel(trainingData.inputs[0].length);

    // 4. O treino; o progresso chega na página como type "progress", a cada época
    // O terceiro argumento é a função de progresso: repassa cada época à página
    await trainModel(model, trainingData, (progress) => postMessage({ type: "progress", ...progress }));

    // 5. Avisa a página que terminou
    // postMessage (sem "worker." na frente) é o do próprio worker: manda para quem o criou
    // "type" etiqueta a resposta, assim como "action" etiqueta o pedido
    postMessage({ type: "trained" });
  },

  // Etapa 5, passo 1: a página manda um usuário e recebe os filmes recomendados para ele
  recommend: ({ user }) => {
    // Sem treino, não há rede para perguntar: avisa a página em vez de dar erro
    if (!model) {
      postMessage({ type: "error", message: "A rede ainda não foi treinada: mande a action train antes" });
      return;
    }

    const recommendations = recommend(user, context, model);
    postMessage({ type: "recommendations", userId: user.id, recommendations });
  },
};

// Passo 4: o worker OUVE os pedidos da página
// "self" é o próprio worker (aqui dentro não existe window nem document: ele não enxerga a página)
// O navegador chama esta função sozinho toda vez que a página faz worker.postMessage(...)
// "e" é o envelope; o objeto que a página mandou ({ action: "train", movies, users }) chega em e.data
self.onmessage = (e) => {
  // Passo 5: separar O QUE FAZER (action) dos DADOS para fazer (o resto)
  // Desestruturação: tira o campo action de dentro do e.data e guarda numa variável
  // ...data ("rest") junta todo o resto do objeto: no "train", vem { movies, users }
  const { action, ...data } = e.data;
  console.log("[WORKER] action:", action);

  // Passo 6: procura a action no cardápio e, se existir, chama a função passando os dados
  // handlers[action] com colchetes = busca pela chave guardada na variável (aqui, handlers["train"])
  // O if protege contra uma action que não existe: sem ele, chamar undefined(data) daria erro
  if (handlers[action]) handlers[action](data);
};
