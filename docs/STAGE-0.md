# Stage 0: audit, architecture and data model

25 December 2026. This is a proposal. Nothing here except the `what_if` fix has been built.

## 1. What exists

| Area | Today | Gap against the brief |
|---|---|---|
| Engine | TypeScript, decimal money, every result has formula, working, inputs and assumptions | No share counts. Ownership is a typed percentage |
| Roles | Founder, business owner, investor | Personal |
| Storage | SQLite, one JSON document per workspace, copied before a schema change | Not encrypted. No backup, restore or export of data. No history |
| Scenarios | Saved plans, compared three at a time | Four at a time, locked baseline, archive, whole-model recalculation |
| Import and export | Linked Excel, OpenDocument and CSV; holdings CSV; PDF | Excel export, templates, duplicate detection, import undo |
| Connections | Stripe (read-only key), Razorpay CSV | Not tested with a live Stripe account |
| AI | Claude add-on, copy for ChatGPT, own key, Ollama | "Connected" still shows once sharing is on, not after a real tool call |
| Updates | Updater code is present, with no signing key | No signed release exists |

Coverage by item is in `COVERAGE.md`.

## 2. The `what_if` bug

**Cause.** The add-on built its tool list from the role that was open when the AI app asked for the list. AI apps keep that list. After the person opened another workspace, the call was checked against the new role, so settings from the old list were refused.

**Fix.** The list no longer depends on the open workspace. `what_if` accepts every role's settings, and `founder_what_if`, `owner_what_if` and `investor_what_if` list only their own. A wrong setting is refused with the open role and its allowed settings. Tests cover every role and switching between them.

People who installed the old add-on need to install the new one.

## 3. Proposed architecture

```
events (dated, append only)  ->  engine replays them  ->  state on any date  ->  results
                                       ^
                        scenario = baseline + its own extra events
```

- **The ledger is the only source for ownership.** The engine replays share events in date order. Percentages are always results.
- **Shares are whole numbers**, held as `BigInt` in the engine and as text in the database. Money stays decimal.
- **A scenario never copies the company.** It points to a locked baseline and holds its own events and assumptions, so it can't change the real records or another scenario.
- **One model run** returns cash, runway, ownership, debt, exit and returns together. Screens and AI tools read from that result.
- **Rounding rule:** new shares are rounded down to whole shares, and the unspent amount is shown. Money is split to the smallest unit, and leftover units go to the largest remainders, then by list order. 100 among three people gives 33.34, 33.33 and 33.33.
- **Reconciliation** runs after every event. If opening + issued − cancelled is not closing, the result is blocked with the event that caused it.

## 4. Proposed data model

| Table | Holds |
|---|---|
| `company` | Name, currency, fiscal year start, authorised shares |
| `holder` | People, funds and the option pool |
| `share_class` | Votes per share, conversion ratio, preference terms, seniority |
| `ledger_event` | Date, order, type, class, from, to, shares, price, currency, round, note, `reverses` |
| `round` | Name, type, date, amount, pre-money, pool rule, terms |
| `instrument` | SAFEs, notes, warrants and loans, with their terms |
| `grant` | ESOP grants, vesting schedule, exercises |
| `cash_entry` | Actual and forecast money in and out |
| `scenario`, `scenario_event` | A baseline and its changes |
| `distribution`, `distribution_line` | Profit distribution, its status and each person's payment |
| `valuation` | Date, value, basis |

`ledger_event` rows can't be edited or deleted: a database trigger refuses it. A correction is a new event that points to the old one.

**Existing data.** The current founder workspace stores percentages only. The migration makes a backup, then creates one opening event for each owner from an assumed total share count, and labels it Assumed until the person enters real counts. The old document is kept.

## 5. Encryption and backup

- SQLCipher through the database library already in use, with a random key in the system keychain. The existing file is converted after a backup, and the plain copy is removed only once the encrypted one opens and matches.
- The key never leaves the computer, so a backup needs its own password. Restoring shows a preview first.
- Two files sit outside the database today: the copy shared with Claude and the list of linked sheets. The linked sheets move into the database. The Claude copy must stay readable by the add-on, so it holds no names and exists only while sharing is on.

## 6. Conflicts and risks

1. **ChatGPT inside finxan** depends on being an open-source app. The repository has no licence yet.
2. **Excel formulas in exports** can match finxan for simple sheets. Circular SAFE conversions and exit waterfalls will export as values with the working beside them.
3. **Signed installers** need an Apple Developer account and a Windows signing certificate. Both cost money and need your identity.
4. **India templates, waterfalls and distributions** stay labelled Beta until a CA or startup lawyer has reviewed them.

## 7. Expected values in section 16

Every numeric example in section 16 was recalculated in a separate script and agrees with the brief. Runway, IRR, EMI, the 70% pool case and break-even already have engine tests. The rest become tests in the stage that builds each one.

## 8. Option pool wording to fix in Stage 1

The app's Post-money and Pre-money choices only change how the pool is sized. In both, existing owners carry it and the new investor isn't diluted. The brief's 3.12 is a pool added after the investment, which dilutes everyone. The app doesn't calculate that yet, and its current label suggests it does.

Proposed choices, with a 10% pool on a 2 crore round at 8 crore pre-money and one owner:

| Choice | Owner | Pool | Investor |
|---|---|---|---|
| Before the investment, existing owners carry it | 70% | 10% | 20% |
| After the investment, everyone carries it | 72% | 10% | 18% |

Today's Pre-money choice (72%, 8%, 20%) would remain for saved plans, so their results don't change.

## 9. Questions that change the architecture

1. Should founder and business owner be two views of one company, or stay separate workspaces? One company lets profit distribution use the cap table directly.
2. Which licence should the repository use? It decides whether ChatGPT sign-in can be built.
3. Are the pool choices in section 8 what you want?
