// TensorFlow.js num lugar só: os outros arquivos importam o tf daqui
// O endereço é de uma CDN: o navegador baixa a biblioteca da internet, sem npm install
// "/+esm" pede a versão no formato de módulo (a que aceita import)
// O número da versão fica fixo para o projeto não mudar sozinho quando sair uma versão nova
// "* as tf" junta tudo o que a biblioteca oferece num objeto só, chamado tf (tf.tensor, tf.sequential...)
import * as tf from "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/+esm";

export { tf };
