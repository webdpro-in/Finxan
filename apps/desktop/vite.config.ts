import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";

/** The phone version is served from the website, so it carries its own safety rules, home screen details and offline copy. */
const phone: Plugin = {
  name: "finxan-phone", apply: "build",
  transformIndexHtml: () => [
    { tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'" }, injectTo: "head-prepend" },
    { tag: "link", attrs: { rel: "manifest", href: "./manifest.webmanifest" } }, { tag: "link", attrs: { rel: "apple-touch-icon", href: "./icon-180.png" } },
    { tag: "meta", attrs: { name: "apple-mobile-web-app-title", content: "finxan" } }, { tag: "meta", attrs: { name: "theme-color", content: "#f5f9fc" } },
  ],
  generateBundle: { order: "post", handler(_, bundle) {
    const files = ["./", ...Object.keys(bundle).filter((f) => f !== "index.html"), ...readdirSync("phone")], hash = createHash("sha256");
    for (const f of Object.values(bundle)) hash.update(f.type === "chunk" ? f.code : f.source);
    const name = `finxan-phone-${hash.digest("hex").slice(0, 12)}`;
    // A new version is saved in full first and takes over the next time finxan opens, so an open page never loses its files.
    this.emitFile({ type: "asset", fileName: "sw.js", source: `const NAME = ${JSON.stringify(name)}, FILES = ${JSON.stringify(files)};
addEventListener("install", (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))));
addEventListener("activate", (e) => e.waitUntil(caches.keys().then((all) => Promise.all(all.filter((k) => k.startsWith("finxan-phone-") && k !== NAME).map((k) => caches.delete(k))))));
addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(NAME).then((c) => c.match(e.request.mode === "navigate" ? "./" : e.request, { ignoreSearch: true })).then((r) => r || fetch(e.request)));
});
` });
  } },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === "phone" ? [phone] : [])],
  clearScreen: false,
  server: { port: 5199, strictPort: true, host: "localhost", watch: { ignored: ["**/src-tauri/**"] } },
  build: { target: "es2022", chunkSizeWarningLimit: 1200 },
  ...(mode === "phone" && { base: "./", publicDir: "phone", build: { target: "es2022", chunkSizeWarningLimit: 1200, outDir: "../web/public/phone", emptyOutDir: true } }),
}));
