// Script da página: conversa com o worker e desenha o resultado na tela

// O treino e a recomendação rodam no worker, em outra thread, para não travar a página
// { type: "module" } permite usar import dentro do worker
// import.meta.url: o endereço deste arquivo, para o caminho do worker valer a partir de src/
const worker = new Worker(new URL("./workers/modelTrainingWorker.js", import.meta.url), { type: "module" });

const status = document.getElementById("status");
const loader = document.getElementById("loader");
const progressBar = document.getElementById("progress-bar");
const userSelect = document.getElementById("user-select");
const recommendButton = document.getElementById("recommend-button");
const likedList = document.getElementById("liked");
const recommendationsList = document.getElementById("recommendations");

// <li> de um filme, usado nas duas listas
// badge: o destaque da direita (a nota do usuário ou a chance dada pela rede)
function movieItem({ title, year, genres }, badge) {
    const tags = genres.map((genre) => `<span class="tag">${genre}</span>`).join("");
    return `
        <li class="movie">
            <div class="movie-info">
                <strong>${title}</strong> <span class="year">${year}</span>
                <div class="tags">${tags}</div>
            </div>
            <span class="badge">${badge}</span>
        </li>`;
}

// Respostas do worker: o "type" diz o que chegou
worker.onmessage = (e) => {
    if (e.data.type === "progress") {
        const { epoch, epochs, accuracy } = e.data;
        status.textContent = `Treinando... época ${epoch} de ${epochs} (acertos: ${(accuracy * 100).toFixed(1)}%)`;
        progressBar.style.width = `${(epoch / epochs) * 100}%`;
    }

    if (e.data.type === "trained") {
        status.textContent = "Rede treinada! Escolha um usuário.";
        loader.classList.add("hidden");
        userSelect.disabled = false;
        recommendButton.disabled = false;
    }

    if (e.data.type === "recommendations") {
        recommendationsList.innerHTML = e.data.recommendations
            .map((movie) => movieItem(movie, `${(movie.score * 100).toFixed(0)}%`))
            .join("");
    }
};

recommendButton.addEventListener("click", () => {
    // value do <option> é o id do usuário, em texto
    const user = users.find((u) => u.id === Number(userSelect.value));
    worker.postMessage({ action: "recommend", user });

    // Nota >= 4: a mesma regra de "gostou" usada no worker
    likedList.innerHTML = user.ratings
        .filter((movie) => movie.rating >= 4)
        .map((movie) => movieItem(movie, `★ ${movie.rating}`))
        .join("");
});

// JSONs gerados pelo "npm run prepare-data"
const movies = await (await fetch("./data/movies.json")).json();
const users = await (await fetch("./data/users.json")).json();

userSelect.innerHTML = users
    .map((user) => `<option value="${user.id}">${user.name}</option>`)
    .join("");

worker.postMessage({ action: "train", movies, users });
status.textContent = "Treinando...";
