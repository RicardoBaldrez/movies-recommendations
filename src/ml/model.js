import { tf } from "./tf.js";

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
export function createModel(inputSize) {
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
// onProgress: função chamada no fim de cada época com o andamento do treino
// (o worker usa para avisar a página; assim este arquivo não depende de estar num worker)
export async function trainModel(model, { inputs, labels }, onProgress) {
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
        onProgress({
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
