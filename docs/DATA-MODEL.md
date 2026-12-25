# Data model

SQLite file `finxan.db` in the app's data folder (`~/Library/Application Support/ai.finxan.desktop` on a Mac).

| Table | Holds |
|---|---|
| `workspace` | id, name, role, currency, sample flag and `body`: the inputs, plan and saved scenarios as JSON |
| `payment_record` | workspace, provider, id, kind, amount, fee, currency, date |
| `sync_state` | where each provider's sync stopped, saved with each page of records |
| `setting` | theme, chosen AI service and model |

- Amounts are text, never `REAL`.
- Payments and sync positions belong to one workspace and are deleted with it. No query adds up across workspaces.
- Payment names, emails and card details are never stored.
- API keys are never stored here. They are in the system keychain.
- Input sources are `connected`, `imported`, `entered` or `assumed`.

## Changing the schema

Add an entry to `MIGRATIONS` in `db.rs`. Never edit a released one. Before upgrading, the app writes `finxan.v<old version>.backup.db` beside the database. Each step runs in a transaction, so a failure leaves the data as it was. An older app refuses to open newer data.
