// Speaks one short line at a time in the browser, away from the page so nothing freezes. It is told only the words to say.
import { KokoroTTS, env } from "./lib/kokoro.web.js";

env.wasmPaths = new URL("./lib/", import.meta.url).href;
let model;
const load = () => (model ??= KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", {
  dtype: "q8", device: "wasm",
  progress_callback: (p) => { if (p.status === "progress" && p.file.endsWith(".onnx") && p.total) postMessage({ type: "progress", part: p.loaded / p.total }); },
}));

onmessage = async ({ data: { line, voice } }) => {
  try {
    const tts = await load();
    postMessage({ type: "ready" });
    if (!line) return;
    const start = performance.now(), sound = await tts.generate(line, { voice }), pcm = sound.audio;
    postMessage({ type: "sound", line, pcm, rate: sound.sampling_rate, took: (performance.now() - start) / 1000 }, [pcm.buffer]);
  } catch { postMessage({ type: "error" }); }
};
