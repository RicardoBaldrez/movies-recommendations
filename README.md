# movies-recommendations

Sistema de recomendação de filmes que roda **inteiro no navegador**: uma rede neural feita com [TensorFlow.js](https://www.tensorflow.org/js) é treinada dentro de um **Web Worker** com notas reais de usuários e, depois, sugere filmes que cada usuário ainda não viu.

Projeto de estudo, adaptado do recomendador de produtos de um e-commerce (Módulo 03 da pós) para filmes, usando o [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset) do Kaggle.

## Como rodar

Pré-requisito: [Node.js](https://nodejs.org/) instalado.

```bash
npm install            # instala o servidor local (browser-sync)
npm run prepare-data   # lê os CSVs de dados-kaggle/ e gera data/movies.json e data/users.json
npm start              # abre a página em http://localhost:3000
```

Os CSVs do Kaggle já vêm no repositório, em `dados-kaggle/`. Os JSONs de `data/` não vão para o git: são sempre gerados pelo `prepare-data`.

## O que a página faz

1. Carrega os filmes e os usuários e manda tudo para o worker treinar a rede.
2. Mostra o treino acontecendo: barra de progresso, época atual e porcentagem de acertos.
3. Quando o treino termina, libera a escolha do usuário.
4. Ao clicar em **Recomendar**, mostra lado a lado:
   - **Gostou de**: os filmes que o usuário avaliou com nota 4 ou mais;
   - **Recomendados**: os 10 filmes que ele ainda não avaliou com maior chance de gostar, segundo a rede.

## Como funciona

```
dados-kaggle/*.csv
      │  npm run prepare-data (Node)
      ▼
data/movies.json + data/users.json
      │  fetch (página)
      ▼
index.html + main.js ──{ action: "train" }──────▶ modelTrainingWorker.js
         ▲          ◀──{ type: "progress" }────     makeContext → createTrainingData
         │          ◀──{ type: "trained" }─────     → createModel → trainModel
         │
         └───────── { action: "recommend" } ───▶   recommend
                    ◀──{ type: "recommendations" }
```

### 1. Preparação dos dados (`scripts/prepare-data.js`)

Lê três arquivos do The Movies Dataset:

| Arquivo | O que tem |
|---|---|
| `movies_metadata.csv` | os filmes: título, gêneros, data de lançamento, nota média do público (TMDB) |
| `ratings_small.csv` | as notas (0.5 a 5) que cada usuário deu a cada filme (MovieLens) |
| `links_small.csv` | a tradução entre o id do filme no MovieLens e o id no TMDB |

Depois de limpar (linhas quebradas, ids repetidos, filmes sem ano ou sem votos), monta uma amostra:

- **100 filmes**: os que receberam mais notas;
- **400 usuários**: os que gostaram (nota ≥ 4) de pelo menos 10 desses filmes;
- **14.687 notas**, das quais 67% são "gostou".

Formato gerado:

```js
// data/movies.json
{ "id": 13, "title": "Forrest Gump", "genres": ["Comedy", "Drama", "Romance"], "year": 1994, "voteAverage": 8.2 }

// data/users.json: cada nota carrega o filme inteiro mais a nota dada (rating)
{ "id": 2, "name": "Usuário 2", "ratings": [{ "id": 9603, "title": "Clueless", ..., "rating": 5 }, ...] }
```

### 2. A régua (`src/machine-learning/context.js`)

`makeContext` calcula o que é preciso para transformar filmes em números: o menor e o maior ano, a menor e a maior nota média, e a posição de cada um dos 17 gêneros no vetor.

### 3. Filmes e usuários viram vetores (`src/machine-learning/encoders.js`)

Uma rede neural só entende números. Cada filme vira um vetor de **19 casas**:

| Casa(s) | Campo | Valor |
|---|---|---|
| 0 | ano | 0 a 1 (0 = filme mais antigo da amostra, 1 = mais novo) |
| 1 | nota média do público | 0 a 1 (0 = menor nota da amostra, 1 = maior) |
| 2 a 18 | gêneros | 1 se o filme tem o gênero, 0 se não tem |

Exemplo, Forrest Gump: `[0.65, 0.91, 1, 1, 1, 0, 0, ...]` (1994, nota 8.2, Comedy + Drama + Romance).

Cada usuário vira a **média dos vetores dos filmes de que ele gostou** (nota ≥ 4). Por isso tem as mesmas 19 casas, na mesma ordem, mas com outro significado:

| Casa(s) | Campo | Valor |
|---|---|---|
| 0 | ano | média dos anos dos filmes que ele curtiu |
| 1 | nota média | média das notas do público desses filmes |
| 2 a 18 | gêneros | fração dos filmes curtidos que têm o gênero (0.47 em Drama = 47% são Drama) |

Exemplo, Usuário 2 (gostou de 15 filmes, quase todos dos anos 90): `[0.64, 0.66, 0.13, 0.47, ...]`.

### 4. Exemplos de treino (`src/machine-learning/trainingData.js`)

Cada nota dada por um usuário vira **um exemplo**:

- **input** (38 casas): o vetor do usuário (0 a 18) seguido do vetor do filme (19 a 37);
- **label** (1 casa): `1` se ele deu nota ≥ 4 ao filme, `0` se não.

A rede vê o input, tenta adivinhar a label e se ajusta quando erra. Os exemplos com label 0 são tão importantes quanto os de label 1: é com eles que a rede aprende o que o usuário **não** curte.

### 5. A rede neural (`src/machine-learning/model.js`)

| Camada | Neurônios | Ativação | Papel |
|---|---|---|---|
| entrada | 38 | - | um par usuário + filme |
| oculta 1 | 128 | relu | encontra padrões nas 38 casas |
| oculta 2 | 64 | relu | combina padrões em padrões maiores |
| oculta 3 | 32 | relu | resume antes da resposta |
| saída | 1 | sigmoid | a chance de o usuário gostar do filme, de 0 a 1 |

São 15.361 pesos ajustáveis, treinados com o otimizador **adam** e a perda **binaryCrossentropy** (a medida de erro para respostas sim/não).

Configuração do treino:

| Opção | Valor | Significado |
|---|---|---|
| `epochs` | 10 | a rede passa 10 vezes por todos os exemplos |
| `batchSize` | 32 | ajusta os pesos a cada 32 exemplos |
| `shuffle` | true | embaralha os exemplos a cada época |
| `validationSplit` | 0.2 | 20% dos exemplos ficam de fora do treino e servem de "prova" |

Resultado típico: **~76% de acertos tanto no treino quanto na prova**. Como a prova é parecida com o treino, a rede aprendeu padrões em vez de decorar os exemplos. Para comparar: chutar sempre "gostou" acertaria 67%.

### 6. A recomendação (`src/machine-learning/recommend.js`)

Para o usuário escolhido:

1. calcula o vetor dele;
2. separa os filmes que ele **ainda não avaliou** (os que já viu ficam de fora, gostando ou não);
3. monta um input de 38 casas para cada um e pergunta à rede (`model.predict`) a chance de ele gostar;
4. ordena da maior chance para a menor e devolve os 10 primeiros.

A rede não aplica regras do tipo "recomende filmes de Drama". Ela combina o perfil do usuário com o que aprendeu sobre os 400 usuários. Por isso pode sugerir um gênero que ele nunca curtiu, se pessoas com gosto parecido curtem.

### 7. O worker (`src/workers/modelTrainingWorker.js`)

Treinar uma rede neural na thread da página travaria a tela. O Web Worker roda em outra thread e conversa com a página só por mensagens:

| Pedido da página (`action`) | Dados | Respostas do worker (`type`) |
|---|---|---|
| `train` | `movies`, `users` | `progress` a cada época, `trained` no fim |
| `recommend` | `user` | `recommendations`, ou `error` se a rede ainda não foi treinada |

A régua e a rede treinada ficam guardadas no worker. Assim, cada recomendação é quase instantânea, sem treinar de novo.

## Estrutura do projeto

```
├── dados-kaggle/                 CSVs originais do The Movies Dataset
├── data/                         JSONs gerados pelo prepare-data (fora do git)
├── scripts/
│   └── prepare-data.js           CSVs → movies.json e users.json
├── src/
│   ├── machine-learning/        Machine Learning: dados → vetores → rede → recomendação
│   │   ├── tf.js                 import do TensorFlow.js (CDN, versão fixa)
│   │   ├── context.js            makeContext: a régua
│   │   ├── encoders.js           encodeMovie e encodeUser: filme/usuário → vetor
│   │   ├── trainingData.js       createTrainingData: pares usuário+filme e labels
│   │   ├── model.js              createModel e trainModel: a rede e o treino
│   │   └── recommend.js          recommend: os 10 filmes com maior chance
│   ├── workers/
│   │   └── modelTrainingWorker.js  recebe os pedidos da página e responde
│   └── main.js                   script da página: conversa com o worker e desenha a tela
├── index.html                    a estrutura da página
└── style.css                     o visual
```

## Tecnologias

- **TensorFlow.js 4.22**, carregado por CDN, sem build;
- **Web Worker** do tipo `module`, que permite `import` dentro do worker;
- **JavaScript puro** (ES modules), sem framework;
- **browser-sync** como servidor local com recarregamento automático;
- **Node.js** para preparar os dados.

## Limitações conhecidas

- **Amostra pequena**: 100 filmes e 400 usuários, para o treino caber em poucos segundos no navegador. Os números ficam nas constantes do topo do `prepare-data.js`.
- **O resultado da prova é um pouco otimista**: o vetor de cada usuário é feito com os filmes de que ele gostou, e esses mesmos filmes aparecem como exemplos de treino com label 1.
- **Viés para filmes bem avaliados**: como a nota média do público entra no vetor, a rede tende a recomendar clássicos com nota alta.
- **A rede é treinada a cada carregamento da página** e não fica salva.

## Créditos

Dados: [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset), de Rounak Banik, no Kaggle (metadados do TMDB e notas do MovieLens).
