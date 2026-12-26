// Gets everything the built-in voice needs, checks each file, and builds the pronunciation helper. Safe to run again.
import { createHash } from "node:crypto";
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, cpSync, createReadStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const dir = join(dirname(fileURLToPath(import.meta.url)), "../src-tauri/voice"), src = join(dir, "src");
mkdirSync(join(dir, "voices"), { recursive: true }); mkdirSync(join(dir, "licences"), { recursive: true }); mkdirSync(src, { recursive: true });
const sums = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "voice-files.json"), "utf8"));
const hash = (f) => new Promise((ok, no) => { const h = createHash("sha256"); createReadStream(f).on("data", (d) => h.update(d)).on("end", () => ok(h.digest("hex"))).on("error", no); });

async function get({ file, url, sha256 }) {
  const to = join(dir, file);
  if (existsSync(to) && (await hash(to)) === sha256) return;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${file}: the download failed (${r.status})`);
  writeFileSync(`${to}.part`, Buffer.from(await r.arrayBuffer()));
  if ((await hash(`${to}.part`)) !== sha256) { rmSync(`${to}.part`); throw new Error(`${file} isn't the expected file, so it was not used`); }
  renameSync(`${to}.part`, to);
  console.log(`Got ${file}`);
}
const jobs = [...sums];
await Promise.all(Array.from({ length: 6 }, async () => { for (let j; (j = jobs.shift()); ) await get(j); }));

/** Runs a build step. On GitHub a failure also shows its last lines on the run's page. */
function run(cmd, args, cwd) {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 28 }), out = `${r.stdout ?? ""}${r.stderr ?? ""}${r.error ?? ""}`;
  if (r.status === 0) return;
  console.error(out.slice(-20000));
  if (process.env.GITHUB_ACTIONS) { const bad = out.split(/\r?\n/).filter((l) => /error|fatal|cannot/i.test(l)); console.log(`::error::${(bad.length ? bad : out.split(/\r?\n/)).slice(-25).join("%0A").slice(-3500)}`); }
  throw new Error(`${cmd} ${args[0]} failed (${r.status})`);
}
const triple = /host: (\S+)/.exec(execFileSync("rustc", ["-vV"], { encoding: "utf8" }))[1], exe = process.platform === "win32" ? ".exe" : "";
const helper = join(dir, `espeak-ng-${triple}${exe}`), tree = join(src, "espeak-ng-1.52.0"), built = join(tree, "build");
if (!existsSync(helper) || !existsSync(join(dir, "espeak-ng-data/hi_dict"))) {
  // One header is a link to a file that comes later, which Windows can't unpack. The real file is copied there instead.
  run("tar", ["-xzf", "espeak.tgz", "--exclude=*/include/espeak/speak_lib.h"], src);
  const headers = join(tree, "src/include"); mkdirSync(join(headers, "espeak"), { recursive: true }); rmSync(join(headers, "espeak/speak_lib.h"), { force: true });
  copyFileSync(join(headers, "espeak-ng/speak_lib.h"), join(headers, "espeak/speak_lib.h"));
  const off = ["BUILD_SHARED_LIBS", "USE_ASYNC", "USE_MBROLA", "USE_LIBSONIC", "USE_LIBPCAUDIO", "USE_KLATT", "USE_SPEECHPLAYER"].map((o) => `-D${o}=OFF`);
  const windows = process.platform === "win32" ? ["-DCMAKE_POLICY_DEFAULT_CMP0091=NEW", "-DCMAKE_MSVC_RUNTIME_LIBRARY=MultiThreaded"] : []; // Needs no extra Microsoft files on the user's computer.
  if (windows.length) {
    // Microsoft's compiler doesn't have this check, so answer "no" for it without changing the source.
    const shim = join(src, "windows.h.txt"); writeFileSync(shim, "#ifndef __has_include_next\n#define __has_include_next(x) 0\n#endif\n");
    process.env.CFLAGS = `/FI"${shim}"`;
  }
  run("cmake", ["-S", tree, "-B", built, "-DCMAKE_BUILD_TYPE=Release", ...windows, "-DCMAKE_OSX_DEPLOYMENT_TARGET=11.0", ...(process.platform === "darwin" ? ["-DCMAKE_OSX_ARCHITECTURES=arm64;x86_64"] : []), ...off]);
  run("cmake", ["--build", built, "--config", "Release", "-j", "4"]);
  const program = [`src/espeak-ng${exe}`, `src/Release/espeak-ng${exe}`].map((f) => join(built, f)).find(existsSync);
  copyFileSync(program, helper);
  for (const f of ["intonations", "phondata", "phonindex", "phontab", "lang", "voices", ...["en", "es", "fr", "hi", "it", "pt"].map((l) => `${l}_dict`)]) cpSync(join(built, "espeak-ng-data", f), join(dir, "espeak-ng-data", f), { recursive: true });
}
copyFileSync(helper, join(dir, `espeak-ng${exe}`)); // The tests run this copy.
// On a Mac the helper runs on both kinds of processor, so every build target can use the same file.
if (process.platform === "darwin") for (const t of ["aarch64-apple-darwin", "x86_64-apple-darwin", "universal-apple-darwin"]) if (t !== triple) copyFileSync(helper, join(dir, `espeak-ng-${t}`));
copyFileSync(join(tree, "COPYING"), join(dir, "licences/espeak-ng-GPL-3.0.txt"));
writeFileSync(join(dir, "licences/README.txt"), `Voice: Kokoro-82M v1.0 by hexgrad, Apache License 2.0. https://huggingface.co/hexgrad/Kokoro-82M
Listening: Whisper small by OpenAI, MIT License, in the whisper.cpp format. https://github.com/ggml-org/whisper.cpp
Pronunciation: eSpeak NG 1.52.0, GNU General Public License 3.0. finxan runs it as a separate program and has not changed it.
Its source code: https://github.com/espeak-ng/espeak-ng/archive/refs/tags/1.52.0.tar.gz
Sound tables for English, Japanese and Chinese follow Misaki by hexgrad, Apache License 2.0. https://github.com/hexgrad/misaki
`);
console.log("The voice is ready.");
