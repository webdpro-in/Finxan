# finxan

See what a money decision does before you make it. A local-first desktop app for founders, business owners and investors, plus its website.

## Run it

You need Node 22 or later. The desktop window also needs Rust and, on a Mac, the Xcode command line tools.

```sh
corepack pnpm install
corepack pnpm desktop   # the desktop app
corepack pnpm dev       # the same screens in a browser: http://localhost:5199
corepack pnpm web       # the website: http://localhost:3100
```

The browser version keeps data in that browser and can't save API keys, so Stripe and hosted AI services work only in the desktop app.

## Check it

```sh
corepack pnpm test        # calculations, imports and AI checks
corepack pnpm typecheck
corepack pnpm test:ui     # full screens (first: pnpm --filter @finxan/desktop exec playwright install chromium)
cd apps/desktop/src-tauri && cargo test   # storage, migrations and key rules
```

## Where things are

| Folder | What it does |
|---|---|
| `packages/engine` | Every calculation. No screens, network or storage. |
| `packages/connect` | CSV import, Stripe, Razorpay, AI services and the AI number check. |
| `packages/ui` | Theme, controls and charts shared by the app and website. |
| `apps/desktop` | The app. Native code is in `src-tauri`. |
| `apps/web` | The website and demo. |
| `docs` | [Architecture](docs/ARCHITECTURE.md), [data model](docs/DATA-MODEL.md), [threat model](docs/THREAT-MODEL.md), [releasing](docs/RELEASING.md) |
