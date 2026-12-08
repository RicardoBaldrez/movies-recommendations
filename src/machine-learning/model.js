import { tf } from "./tf.js";

// Cria a rede neural (só a estrutura; quem treina é o trainModel)
// | Camada    | Neurônios | Ativação | Papel                                              |
// |-----------|-----------|----------|----------------------------------------------------|
// | entrada   | 38        | -        | uma linha do inputs (usuário + filme)              |
// | oculta 1  | 128       | relu     | combina as 38 casas e encontra padrões             |
// | oculta 2  | 64        | relu     | combina padrões em padrões maiores                 |
// | oculta 3  | 32        | relu     | resume tudo antes da resposta                      |
// | saída     | 1         | sigmoid  | a chance de o usuário gostar do filme, de 0 a 1    |
export function createModel(inputSize) {
  const model = tf.sequential();

  model.add(tf.layers.dense({ inputShape: [inputSize], units: 128, activation: "relu" }));
  model.add(tf.layers.dense({ units: 64, activation: "relu" }));
  model.add(tf.layers.dense({ units: 32, activation: "relu" }));
  model.add(tf.layers.dense({ units: 1, activation: "sigmoid" }));

  // adam: como ajustar os pesos a cada erro
  // binaryCrossentropy: a medida do erro para respostas sim/não (1 ou 0)
  // accuracy: a porcentagem de acertos, para acompanhar o treino
  model.compile({
    optimizer: tf.train.adam(0.01),
    loss: "binaryCrossentropy",
    metrics: ["accuracy"],
  });

  return model;
}

// Treina a rede com os exemplos
// | Opção           | Valor | O que significa                                                |
// |-----------------|-------|----------------------------------------------------------------|
// | epochs          | 10    | quantas vezes a rede passa por todos os exemplos               |
// | batchSize       | 32    | quantos exemplos ela vê antes de ajustar os pesos              |
// | shuffle         | true  | embaralha os exemplos a cada época                             |
// | validationSplit | 0.2   | 20% dos exemplos viram "prova": não treinam, só testam;        |
// |                 |       | acertar bem no treino e mal na prova = a rede decorou          |
//
// onProgress é chamada no fim de cada época (o worker repassa para a página)
export async function trainModel(model, { inputs, labels }, onProgress) {
  // xs = o que entra (inputs), ys = a resposta certa (labels)
  const xs = tf.tensor2d(inputs);
  const ys = tf.tensor2d(labels);

  const epochs = 10;

  await model.fit(xs, ys, {
    epochs,
    batchSize: 32,
    shuffle: true,
    validationSplit: 0.2,
    callbacks: {
      // logs: loss/acc no treino, val_loss/val_acc na prova
      onEpochEnd: (epoch, logs) => {
        onProgress({
          epoch: epoch + 1, // o TensorFlow conta a partir de 0
          epochs,
          loss: logs.loss,
          accuracy: logs.acc,
          valLoss: logs.val_loss,
          valAccuracy: logs.val_acc,
        });
      },
    },
  });

  // Tensores não são liberados sozinhos da memória
  xs.dispose();
  ys.dispose();
}
