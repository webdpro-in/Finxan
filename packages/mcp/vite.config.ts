import { defineConfig } from "vite";
/** One self-contained file, because the add-on runs on the Node that ships inside Claude. */
export default defineConfig({ build: { ssr: "src/main.ts", outDir: "dist/bundle/server", target: "node18", rollupOptions: { output: { entryFileNames: "index.js" } } }, ssr: { noExternal: true } });
