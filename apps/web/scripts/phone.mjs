// Builds the phone version of the app into the website, at /phone/.
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
const app = fileURLToPath(new URL("../../desktop/", import.meta.url));
execFileSync(process.execPath, ["node_modules/vite/bin/vite.js", "build", "--mode", "phone", "--logLevel", "warn"], { cwd: app, stdio: "inherit" });
