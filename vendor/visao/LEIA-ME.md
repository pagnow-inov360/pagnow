Bibliotecas usadas pelo Painel › Prevenção › Enviar vídeos (rodam no navegador; nada sai do aparelho além dos alertas):
- tesseract.js 7.0.0 + tesseract.js-core (simd-lstm e lstm) + eng.traineddata (4.0.0_best_int): lê a hora gravada na imagem. Licença Apache-2.0.
- @tensorflow/tfjs 4.22.0 + @tensorflow-models/coco-ssd 2.2.3: encontra pessoas na imagem (só "pessoa", sem reconhecimento facial). Licença Apache-2.0.
  Os pesos do modelo vêm de storage.googleapis.com/tfjs-models (padrão da biblioteca).
