# Releasing

Until this setup is done, the app says updates aren't set up and the website says installers aren't published.

## One-time setup

1. Create the update keys on your own computer: `corepack pnpm --filter @finxan/desktop tauri signer generate -w ~/.tauri/finxan.key`. Keep a safe backup. If you lose the key, installed apps can't be updated.
2. In GitHub, create an environment called `release` that needs your approval.
3. Add the private key and its password as environment secrets: `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`.
4. Add the public key as an environment variable: `TAURI_UPDATER_PUBKEY`.
5. For a Mac app that opens without warnings, join the Apple Developer Program and add the `APPLE_*` secrets named in `release.yml`. Windows needs its own code-signing certificate, which this workflow doesn't cover yet.
6. Update downloads need a public repository, or another public address set in `release.yml`.

## Each release

1. Set the same version in `tauri.conf.json`, `Cargo.toml`, both app `package.json` files and `apps/web/app/site.ts`. Update the changelog page.
2. Push a tag such as `v0.1.0` and approve the run.
3. Test the draft's installers, including an update from the previous version. Then publish the draft.
4. Add the download addresses to `apps/web/app/site.ts` and publish the website.
