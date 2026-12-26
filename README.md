# finxan

See what a money decision does before you make it. A local-first desktop app for founders, business owners and investors, plus its website.

## Run it

You need Node 22 or later. The desktop window also needs Rust and, on a Mac, the Xcode command line tools.

```sh
corepack pnpm install
node apps/desktop/scripts/voice.mjs   # once: gets the voice files (about 300 MB) and builds the pronunciation helper. Needs CMake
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

## The voice

finxan speaks 8 languages with 54 voices, using Kokoro-82M (Apache 2.0), and understands speech with Whisper (MIT). Both run on the computer. eSpeak NG (GPL 3) turns words into sounds for some languages. It is a separate program that finxan starts, and its licence and source link ship with the app. Voice files are not in git.

On the website, "Hear it live" runs the same model in the visitor's browser with kokoro-js, in English only. The microphone there uses Whisper base.en the same way. The models (about 92 MB and 77 MB) come from Hugging Face after a click. The other languages play recordings made by the app.

## Currencies

finxan starts in US dollars and works in every common currency. The list, symbols and sample sizes are in `packages/engine/src/currency.ts`. finxan never looks up exchange rates: the person enters the rate and its date.

## Put the website online

`.github/workflows/site.yml` builds and publishes the website on each push to `main`. Once, in the repository settings, set Pages > Source to "GitHub Actions". For a site in a folder, build with `NEXT_PUBLIC_BASE=/folder`.

## Where things are

| Folder | What it does |
|---|---|
| `packages/engine` | Every calculation. No screens, network or storage. |
| `packages/connect` | Linked spreadsheets, CSV import, Stripe, Razorpay, AI services and the AI number check. |
| `packages/mcp` | The add-on for the Claude desktop app. It uses the same engine. |
| `packages/ui` | Theme, controls and charts shared by the app and website. |
| `apps/desktop` | The app. Native code is in `src-tauri`. |
| `apps/web` | The website and demo. |
| `docs` | [Architecture](docs/ARCHITECTURE.md), [data model](docs/DATA-MODEL.md), [threat model](docs/THREAT-MODEL.md), [releasing](docs/RELEASING.md) |
