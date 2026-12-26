import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";
const { version } = JSON.parse(readFileSync("package.json", "utf8"));
const m = JSON.parse(readFileSync("manifest.json", "utf8"));
writeFileSync("dist/bundle/manifest.json", JSON.stringify({ ...m, version }, null, 2));
writeFileSync("dist/bundle/package.json", '{"type":"module"}');
copyFileSync("icon.png", "dist/bundle/icon.png");
execFileSync("node_modules/.bin/mcpb", ["pack", "dist/bundle", "dist/finxan.mcpb"], { stdio: "inherit" });
