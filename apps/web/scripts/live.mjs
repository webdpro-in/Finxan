// Copies the parts of the live voice that run in the browser next to the site, so visitors don't load code from another company.
// The voice model itself is about 92 MB and comes from Hugging Face, only after a visitor asks for it.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const here = createRequire(import.meta.url), kokoro = here.resolve("kokoro-js"), engine = dirname(createRequire(kokoro).resolve("@huggingface/transformers"));
const to = new URL("../public/live/lib/", import.meta.url).pathname;
mkdirSync(to, { recursive: true });
copyFileSync(join(dirname(kokoro), "kokoro.web.js"), join(to, "kokoro.web.js"));
for (const f of ["ort-wasm-simd-threaded.jsep.mjs", "ort-wasm-simd-threaded.jsep.wasm"]) copyFileSync(join(engine, f), join(to, f));
