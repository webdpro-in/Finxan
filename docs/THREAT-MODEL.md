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
| A malicious page in the app window | Strict content policy, no remote pages, minimal permissions. | Inline styles are allowed for charts. |
| A fake update | Updates must match the signing key, and install only after a click. | A stolen signing key. Keep it only in CI secrets. |
| An update loses data | Backup before a schema change, transactions, refusal to open newer data. | A lost or broken disk. finxan doesn't make off-device backups. |
| Someone opens the computer | None beyond the computer's own login. | **The database is not encrypted.** Use a login password and disk encryption. |
