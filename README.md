# movies-recommendations

Sistema de recomendação de filmes que roda no navegador, com uma rede neural treinada em **TensorFlow.js** dentro de um **Web Worker**.

Projeto de estudo baseado no recomendador de produtos do e-commerce (Módulo 03 da pós), adaptado para filmes usando o [The Movies Dataset](https://www.kaggle.com/datasets/rounakbanik/the-movies-dataset) do Kaggle.

## Como rodar

### 1. Instalar as dependências

```bash
npm install
```

### 2. Gerar os dados do projeto

```bash
npm run prepare-data
```

Esse comando lê os CSVs do Kaggle que já vêm no repositório, em `dados-kaggle/`, e gera `data/movies.json` (os 100 filmes com mais notas) e `data/users.json` (os usuários que gostaram de pelo menos 10 desses filmes).

### 3. Abrir no navegador

```bash
npm start
```

A página abre em `http://localhost:3000`. Por enquanto ela só testa o worker, então abra o console do navegador para acompanhar.

## Etapas

1. Escolher e entender os dados
2. Preparar os dados (`scripts/prepare-data.js`)
3. Transformar filmes e usuários em vetores (`src/workers/modelTrainingWorker.js`)
4. Treinar o modelo
5. Recomendar filmes
6. Interface
