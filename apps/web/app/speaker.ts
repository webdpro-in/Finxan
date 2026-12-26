import { BASE } from "./site";

export type State = { is: "off" | "making" | "talking" | "error" } | { is: "loading"; part: number };
interface Hand { worker: Worker; ready: boolean; line: string | null }
interface Sound { pcm: Float32Array<ArrayBuffer>; rate: number }

/** "One. Two 3.5." becomes two lines. A dot inside a number doesn't end a line. */
export const linesOf = (text: string): string[] => (text.match(/(?:[^.!?]|[.!?](?=\S))+[.!?]*/g) ?? []).flatMap((l) => {
  // Long sentences are also cut at a comma, where a speaker would pause, so the first part can start sooner.
  const out: string[] = [];
  for (const bit of l.trim().split(/(?<=,) /)) if (out.length && (out.at(-1)!.length < 28 || bit.length < 18)) out[out.length - 1] += ` ${bit}`; else out.push(bit);
  return out;
}).filter(Boolean);

/**
 * The same open voice model as the app, running in the browser. A browser gives a normal website one processor core per worker,
 * so two workers make sentences side by side. The model downloads once, on the first request, and the browser keeps it.
 */
class Speaker {
  state: State = { is: "off" };
  private heard = new Set<() => void>();
  private hands: Hand[] = [];
  private made = new Map<string, Sound>();
  private want: string[] = [];
  private saying: { lines: string[]; next: number; at: number; left: number } | null = null;
  private playing: AudioBufferSourceNode[] = [];
  private audio: AudioContext | null = null;
  /** Seconds of sound per letter, and seconds of work per second of sound. */
  private pace = 0.075;
  private slow = 2.5;

  subscribe = (f: () => void) => { this.heard.add(f); return () => { this.heard.delete(f); }; };
  now = () => this.state;
  private set(s: State) { this.state = s; this.heard.forEach((f) => f()); }

  /** Browsers allow sound only after a tap, so the tap that starts listening also unlocks the answer. It gets the voice ready too. */
  wake() { this.audio ??= new AudioContext(); void this.audio.resume(); if (!this.hands.length) { this.hire(); this.hands[0]!.worker.postMessage({}); } }
  say(text: string) {
    this.stop();
    this.wake();
    this.saying = { lines: linesOf(text), next: 0, at: 0, left: 0 };
    this.set(this.hands.some((h) => h.ready) ? { is: "making" } : { is: "loading", part: 0 });
    this.want = this.saying.lines.filter((l) => !this.made.has(l));
    this.work(); this.play();
  }
  /** Makes an answer ahead of time, but only for someone who already chose to hear one. */
  prepare(text: string) { if (this.saying || !this.hands.some((h) => h.ready)) return; this.want = linesOf(text).filter((l) => !this.made.has(l)); this.work(); }
  stop() { this.saying = null; this.want = []; this.playing.forEach((p) => { p.onended = null; p.stop(); }); this.playing = []; if (this.state.is !== "off") this.set({ is: "off" }); }

  private fail() { this.hands.forEach((h) => h.worker.terminate()); this.hands = []; const asked = !!this.saying; this.stop(); if (asked) this.set({ is: "error" }); }
  private hire() {
    const hand: Hand = { worker: new Worker(`${BASE}/live/worker.js`, { type: "module" }), ready: false, line: null };
    this.hands.push(hand);
    hand.worker.onerror = () => this.fail();
    hand.worker.onmessage = ({ data: m }) => {
      if (m.type === "error") return this.fail();
      if (m.type === "progress") { if (this.state.is === "loading") this.set({ is: "loading", part: m.part }); return; }
      if (m.type === "ready") {
        if (hand.ready) return;
        hand.ready = true;
        if (this.state.is === "loading") this.set({ is: "making" });
        // The second worker starts after the first, so the model comes from the browser's copy and not a second download.
        if (this.hands.length === 1 && (navigator.hardwareConcurrency || 1) >= 6) this.hire();
        return this.work();
      }
      const seconds = m.pcm.length / m.rate;
      this.pace = seconds / m.line.length; this.slow = m.took / seconds;
      if (this.made.size > 60) this.made.delete(this.made.keys().next().value!);
      this.made.set(m.line, { pcm: m.pcm, rate: m.rate });
      hand.line = null;
      this.work(); this.play();
    };
    if (!this.hands[0]!.ready) this.work(); else hand.worker.postMessage({});
  }
  private work() {
    for (const h of this.hands) {
      if (h.line || (!h.ready && h !== this.hands[0])) continue;
      const line = this.want.find((l) => !this.hands.some((x) => x.line === l));
      if (!line) return;
      this.want = this.want.filter((l) => l !== line);
      h.line = line; h.worker.postMessage({ line, voice: "af_heart" });
    }
  }
  private play() {
    const s = this.saying, audio = this.audio;
    if (!s || !audio) return;
    if (this.state.is !== "talking") {
      // Start once the rest will be ready in time, so the voice doesn't stop halfway.
      const first = s.lines.findIndex((l) => !this.made.has(l));
      if (first === 0) return;
      const secs = (ls: string[]) => ls.reduce((n, l) => n + l.length, 0) * this.pace;
      if (first > 0 && secs(s.lines.slice(first).filter((l) => !this.made.has(l))) * this.slow / Math.min(this.hands.length, s.lines.length - first) > secs(s.lines.slice(0, first))) return;
      this.set({ is: "talking" });
    }
    for (let x = this.made.get(s.lines[s.next]!); x; x = this.made.get(s.lines[s.next]!)) {
      const b = audio.createBuffer(1, x.pcm.length, x.rate), p = audio.createBufferSource();
      b.copyToChannel(x.pcm, 0); p.buffer = b; p.connect(audio.destination);
      s.at = Math.max(s.at, audio.currentTime + 0.05); p.start(s.at); s.at += b.duration; s.next++; s.left++;
      p.onended = () => { s.left--; if (this.saying === s && !s.left && s.next === s.lines.length) this.stop(); };
      this.playing.push(p);
    }
  }
}
export const speaker = new Speaker();
