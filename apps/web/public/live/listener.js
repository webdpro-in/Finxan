// Turns a short recording into words in the browser. The sound never leaves the page.
import { env, pipeline } from "./lib/transformers.min.js";

env.allowLocalModels = false;
env.backends.onnx.wasm.wasmPaths = new URL("./lib/", import.meta.url).href;
let model;
const parts = {};
const load = () => (model ??= pipeline("automatic-speech-recognition", "onnx-community/whisper-base.en", {
  dtype: "q8", device: "wasm",
  progress_callback: (p) => { if (p.status !== "progress" || !p.file.endsWith(".onnx") || !p.total) return; parts[p.file] = [p.loaded, p.total]; const all = Object.values(parts); postMessage({ type: "progress", part: all.reduce((n, x) => n + x[0], 0) / Math.max(76e6, all.reduce((n, x) => n + x[1], 0)) }); },
}));

onmessage = async ({ data: { sound } }) => {
  try {
    const hear = await load();
    postMessage({ type: "ready" });
    if (sound) postMessage({ type: "words", text: (await hear(sound)).text.trim() });
  } catch { model = undefined; postMessage({ type: "error" }); }
};
