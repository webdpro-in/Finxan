import { BASE } from "./site";

let worker: Worker | null = null, warm = false;
const stopWorker = () => { worker?.terminate(); worker = null; warm = false; };
/** Loads the listening model once and turns sound into words. `sound` is one channel at 16,000 samples a second. */
function words(sound: Float32Array<ArrayBuffer> | null, progress: (part: number) => void): Promise<string> {
  worker ??= new Worker(`${BASE}/live/listener.js`, { type: "module" });
  const w = worker;
  return new Promise((ok, no) => {
    const fail = () => { stopWorker(); no(new Error("Listening couldn’t load. Check your connection and try again.")); };
    w.onerror = fail;
    w.onmessage = ({ data: m }) => { if (m.type === "progress" && !warm) progress(m.part); else if (m.type === "error") fail(); else if (m.type === "ready") { warm = true; if (!sound) ok(""); } else if (m.type === "words") ok(m.text); };
    w.postMessage({ sound });
  });
}
export const loadListener = (progress: (part: number) => void) => (warm ? Promise.resolve("") : words(null, progress));

export interface Recording { /** Ends the recording and returns the words, or an empty string when nothing was said. */ done: () => Promise<string>; cancel: () => void }
/** Records until told to stop, or until the person has been quiet for a moment after speaking. */
export async function record(level: (v: number) => void, quiet: () => void): Promise<Recording> {
  let stream: MediaStream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
  catch (e) { throw new Error(e instanceof DOMException && e.name === "NotFoundError" ? "No microphone was found. You can type your question." : "The microphone is off for this page. Allow it in your browser, or type your question."); }
  const audio = new AudioContext(), meter = audio.createAnalyser(), rec = new MediaRecorder(stream), bits: Blob[] = [], wave = new Float32Array(1024);
  await audio.resume();
  audio.createMediaStreamSource(stream).connect(meter); meter.fftSize = 1024;
  rec.ondataavailable = (e) => { if (e.data.size) bits.push(e.data); };
  rec.start();
  let spoke = 0, still = Date.now(), ended = false;
  const start = still, timer = setInterval(() => {
    meter.getFloatTimeDomainData(wave);
    const v = Math.sqrt(wave.reduce((n, x) => n + x * x, 0) / wave.length);
    level(Math.min(1, v * 9));
    if (v > 0.012) { spoke++; still = Date.now(); }
    if (!ended && (Date.now() - still > (spoke > 2 ? 1500 : 8000) || Date.now() - start > 28_000)) { ended = true; quiet(); }
  }, 80);
  const close = () => { clearInterval(timer); stream.getTracks().forEach((t) => t.stop()); void audio.close(); };
  const stopped = () => new Promise<void>((ok) => { if (rec.state === "inactive") return ok(); rec.onstop = () => ok(); rec.stop(); });
  return {
    cancel: () => { ended = true; void stopped().then(close); },
    done: async () => {
      ended = true; await stopped();
      const any = spoke > 2;
      close();
      if (!any) return "";
      const raw = await new Blob(bits, { type: rec.mimeType }).arrayBuffer(), one = new OfflineAudioContext(1, 1, 16_000), full = await one.decodeAudioData(raw), to = new OfflineAudioContext(1, Math.max(1, Math.ceil(full.duration * 16_000)), 16_000), src = to.createBufferSource();
      src.buffer = full; src.connect(to.destination); src.start();
      const text = await words((await to.startRendering()).getChannelData(0).slice(), () => {});
      // Whisper writes notes such as "[BLANK_AUDIO]" or "(wind)" when there are no words.
      return text.replace(/\[[^\]]*\]|\([^)]*\)/g, "").trim();
    },
  };
}
