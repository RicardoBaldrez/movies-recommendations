// Web Worker: treina a rede e recomenda em segundo plano, sem travar a página
// Conversa com a página só por mensagens:
// - recebe { action, ...dados }
// - responde { type, ...dados }
//
// | Action    | Dados            | Respostas (type)                                  |
// |-----------|------------------|---------------------------------------------------|
// | train     | movies, users    | "progress" a cada época, "trained" no fim         |
// | recommend | user             | "recommendations" ou "error" (se não treinou)     |
import { makeContext } from "../machine-learning/context.js";
import { createTrainingData } from "../machine-learning/trainingData.js";
import { createModel, trainModel } from "../machine-learning/model.js";
import { recommend } from "../machine-learning/recommend.js";

// Guardados entre mensagens: o "recommend" usa a régua e a rede do último "train"
let context = null;
let model = null;

const handlers = {
  train: async ({ movies, users }) => {
    context = makeContext(movies, users);
    const trainingData = createTrainingData(context);
    model = createModel(trainingData.inputs[0].length);

    await trainModel(model, trainingData, (progress) => postMessage({ type: "progress", ...progress }));

    postMessage({ type: "trained" });
  },

  recommend: ({ user }) => {
    if (!model) {
      postMessage({ type: "error", message: "A rede ainda não foi treinada: mande a action train antes" });
      return;
    }

    const recommendations = recommend(user, context, model);
    postMessage({ type: "recommendations", userId: user.id, recommendations });
  },
};

self.onmessage = (e) => {
  const { action, ...data } = e.data;
  if (handlers[action]) handlers[action](data);
};
