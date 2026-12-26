# Threat model

What matters: financial data, API keys, and results people can trust.

| Threat | Protection | What remains |
|---|---|---|
| A key leaks | Kept in the system keychain. Rust uses it; there is no command to read it back. Errors never include keys or addresses. Redirects are off. | The key passes through the entry field once. Malware running as the user can reach the keychain. |
| finxan moves money | Only `rk_` Stripe keys are accepted. Only GET to two Stripe lists exists. | A person can create a restricted key with write access. finxan has no code to use it, but the setup steps ask for read-only. |
| A key is sent to the wrong place | Known services have fixed addresses. A custom key is tied to its host. HTTPS is required except on this computer. | A custom service the user chooses can see what it is sent. |
| Private data goes to an AI | Off by default. The exact text is shown before sending. Names aren't added. | Names typed into a question are sent. Tool results in the same conversation are sent without a second prompt. |
| Imported text gives the AI instructions | Labels from files are not sent; imported text is treated as data. | A model can still write something wrong or misleading. |
| AI invents a number | Numbers are checked against engine results and user input. | A real number can be used in a wrong sentence. The check doesn't judge meaning. |
| AI changes the wrong number | Changes are drafts with old and new values, checked for type and range. Amounts the person never gave are flagged. Undo is offered. | A person can approve a mistake without reading it. |
| Claude reads finxan data | Off until Allow is selected. Names are replaced, and Stop sharing deletes the copy. | The copy is a plain file on the computer. Claude receives the numbers it asks for, and replies in the Claude app are not checked by finxan. |
| A malicious page in the app window | Strict content policy, no remote pages, minimal permissions. | Inline styles are allowed for charts. |
| A fake update | Updates must match the signing key, and install only after a click. | A stolen signing key. Keep it only in CI secrets. |
| An update loses data | Backup before a schema change, transactions, refusal to open newer data. | A lost or broken disk. finxan doesn't make off-device backups. |
| Someone opens the computer | None beyond the computer's own login. | **The database is not encrypted.** Use a login password and disk encryption. |

## Voice

- Recording starts only from the talk key or the microphone button, and stops on release, on a tap or after silence. Sound is held in memory and dropped once it has been turned into words. It is never written to disk or sent.
- The voice and speech models run locally, and the model library's usage reporting is switched off. Downloads in the build script are checked against fixed SHA-256 values.
- A question spoken by voice follows the same consent step as a typed one before it goes to an AI.
- On a Mac, finxan sees the Fn key only while its own window is in front.
- A mistake in hearing can change a question. The words finxan heard are always shown above the answer.

- Keep talking is off until the person turns it on. The microphone then opens again after each spoken answer, and the conversation ends after silence.
- The website's voice and listening models download from Hugging Face after a click, so Hugging Face sees the visitor's address. Recordings, words and numbers stay in the browser. The downloads aren't checked against a fixed hash.

## Linked spreadsheets

- The user picks a file in the system's own window. The page can't name a path, and the path is stored in `sheet-links.json` in the app data folder.
- finxan has no code that writes to a spreadsheet. Cell text is data, is shortened, and is never run. Files over 25 MB are refused.
- Google access uses `drive.file`, which covers only the sheet picked. Google describes it as edit access; finxan only sends GET requests. Microsoft's `Files.Read` covers the user's OneDrive, and the consent screen in finxan says so.
- Refresh tokens are kept in the system keychain only. Sign-in checks `state` and uses PKCE. When Microsoft redirects a download, the token isn't forwarded.
- Disconnect deletes the token from this computer. It doesn't yet revoke access at Google or Microsoft; the user can do that in their account settings.
