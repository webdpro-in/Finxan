import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import type { Shared } from "@finxan/connect";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { call, tools } from "./tools";

const APP = "ai.finxan.desktop";
const folder = process.platform === "darwin" ? join(homedir(), "Library/Application Support", APP) : process.platform === "win32" ? join(process.env.APPDATA ?? join(homedir(), "AppData/Roaming"), APP) : join(process.env.XDG_DATA_HOME ?? join(homedir(), ".local/share"), APP);
const file = process.env.FINXAN_SHARE_FILE ?? join(folder, "claude-share.json");
/** Read again for every request, so turning sharing off takes effect at once. */
const shared = (): Shared | null => { try { const s = JSON.parse(readFileSync(file, "utf8")) as Shared; return s.version === 1 ? s : null; } catch { return null; } };

const server = new Server({ name: "finxan", version: "0.1.0" }, { capabilities: { tools: {} } });
server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: tools().map((t) => ({ name: t.name, description: t.description, inputSchema: t.schema as { type: "object" }, annotations: { readOnlyHint: true, openWorldHint: false } })) }));
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  try { return { content: [{ type: "text", text: JSON.stringify(call(params.name, params.arguments ?? {}, shared(), new Date().toISOString().slice(0, 10))) }] }; }
  catch (e) { return { isError: true, content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }] }; }
});
await server.connect(new StdioServerTransport());
