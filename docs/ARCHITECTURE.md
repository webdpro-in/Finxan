# Architecture

```
engine  <-  connect  <-  desktop screens  <->  Rust: SQLite, keychain, network
engine  <-  ui       <-  desktop and website
```

- **The engine is the only place that calculates.** Each result is a `Calc`: value, formula, working, inputs with their source, and assumptions. Screens display it and never repeat the formula.
- **Money is decimal.** Amounts travel and are stored as decimal strings with a currency. Plain numbers are used only to draw charts and to pick a starting guess for IRR, which is then refined in decimal.
- **The screens cannot reach the internet.** The content policy blocks it. Requests go through `src-tauri/src/net.rs`, which attaches the key and allows only fixed addresses.
- **Linked spreadsheets are read-only.** `src-tauri/src/sheet.rs` reads Excel, OpenDocument and CSV files with `calamine`. The page never sees the file path. `packages/connect/src/sheet.ts` maps cells to inputs, remembers the label beside each cell, and stops if the label is gone. A changed file is noticed within about 5 seconds while the app is open.
- **Google Sheets and Excel online** sign in through the system browser with PKCE and a loopback address, with no client secret. They're off until a build sets `FINXAN_GOOGLE_CLIENT_ID` and `FINXAN_MICROSOFT_CLIENT_ID`. These are public app IDs, not secrets. The flow is tested against a local stand-in, not yet against the real services.
- **Payment services share one interface**, `PaymentProvider`. Stripe can sync; Razorpay is CSV only.
- **AI gets tools, not arithmetic.** It can ask the engine for a what-if, loan, break-even or returns result. Every number in a reply is compared with engine results and user input, and unknown numbers are flagged.
- **finxan ranks, the person sets the goal.** `packages/engine/src/decide.ts` drops options that break the person's limits and orders the rest by what they said matters. The screens, the AI tools and the Claude add-on all use this one ranking. It covers funding rounds and business plans. For investments it only works out what a target would take, and never says buy, sell or hold.
- **Pages explain themselves.** `packages/engine/src/read.ts` turns results into short sentences. Every number in a sentence is a `Calc` with its own formula, and a sentence is left out when a number is missing.
- **What-if questions work without AI.** `packages/connect/src/whatif.ts` understands common English phrases with fixed rules, repeats what it understood, and gives up if any part is unclear.
- **AI can draft changes, never save them.** `packages/connect/src/tasks.ts` turns a request into a list of checked steps. The panel shows old and new values, and only the Apply button writes them. The Claude add-on doesn't get these tools.
- **The website is static files** and runs the same engine in the browser.

## Decisions

| Decision | Reason |
|---|---|
| Workspace details are one JSON document per row | The three roles have different fields, and a workspace is always loaded whole. |
| IRR searches on ln(1 + rate) | It covers losses near -100% and very large gains with one method. |
| No Razorpay live connection | Partner OAuth needs a client secret, which can't be kept safe in a desktop app. It needs a small token server. |
| Perplexity uses its gateway address | Its older chat address stopped being supported in September 2026. |

## Claude add-on

`packages/mcp` is a local MCP server, bundled as `finxan.mcpb` and shipped inside the app. Its tools only read or calculate. When a person selects Allow in Connections, the app keeps `claude-share.json` in its data folder: the open workspace with the names of people, customers and companies replaced. Stop sharing deletes it. ChatGPT can't reach a local MCP server, so it gets a summary the person copies.
