# Architecture

```
engine  <-  connect  <-  desktop screens  <->  Rust: SQLite, keychain, network
engine  <-  ui       <-  desktop and website
```

- **The engine is the only place that calculates.** Each result is a `Calc`: value, formula, working, inputs with their source, and assumptions. Screens display it and never repeat the formula.
- **Money is decimal.** Amounts travel and are stored as decimal strings with a currency. Plain numbers are used only to draw charts and to pick a starting guess for IRR, which is then refined in decimal.
- **The screens cannot reach the internet.** The content policy blocks it. Requests go through `src-tauri/src/net.rs`, which attaches the key and allows only fixed addresses.
- **Payment services share one interface**, `PaymentProvider`. Stripe can sync; Razorpay is CSV only.
- **AI gets tools, not arithmetic.** It can ask the engine for a what-if, loan, break-even or returns result. Every number in a reply is compared with engine results and user input, and unknown numbers are flagged.
- **The website is static files** and runs the same engine in the browser.

## Decisions

| Decision | Reason |
|---|---|
| Workspace details are one JSON document per row | The three roles have different fields, and a workspace is always loaded whole. |
| IRR searches on ln(1 + rate) | It covers losses near -100% and very large gains with one method. |
| No Razorpay live connection | Partner OAuth needs a client secret, which can't be kept safe in a desktop app. It needs a small token server. |
| Perplexity uses its gateway address | Its older chat address stopped being supported in September 2026. |

An MCP server for the engine is a later stage. The engine has no dependencies on screens or storage, so it can be added beside it.
