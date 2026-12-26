# Releasing

## Publish the installers

1. Set the same version in `tauri.conf.json`, `Cargo.toml` and both app `package.json` files. Update the changelog page.
2. On GitHub, open **Actions**, choose **Release**, then **Run workflow**. (Pushing a tag such as `v0.1.0` does the same.)
3. It makes a draft release with these files:

   | System | Files |
   |---|---|
   | Mac, M1 or newer | `.dmg` |
   | Windows 10 or later | `-setup.exe`, and `.msi` for company-managed computers |
   | Linux, 64-bit Intel or AMD, Ubuntu 24.04 or newer | `.AppImage`, `.deb`, `.rpm` |

4. Install and open each file on a real computer. Then publish the draft.
5. The website rebuilds itself and offers the new files. Nothing needs editing.

## Optional keys

The build works without any of these. Add them as secrets in an environment called `release`.

- **Updates inside the app.** Without this, people download each new version by hand, so add it before many people install finxan. Create the keys on your own computer: `corepack pnpm --filter @finxan/desktop tauri signer generate -w ~/.tauri/finxan.key`. Keep a safe backup: if you lose the key, installed apps can't be updated. Add `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` as secrets, and `TAURI_UPDATER_PUBKEY` as a variable.
- **No warning on Mac.** Join the Apple Developer Program and add the `APPLE_*` secrets named in `release.yml`. Then set `SIGNED.mac` to `true` in `apps/web/app/site.ts`.
- **No warning on Windows.** This needs a Windows code-signing certificate, which the workflow doesn't use yet.

Downloads and updates need a public repository.
