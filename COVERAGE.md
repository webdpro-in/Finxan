# Coverage of the calculation catalogue

Measured at Stage 0, 25 December 2026. An item is Done only when it is calculated or recorded, explained in plain words, visible in the app and tested. Partial means some of that exists today.

**4 done, 48 partial, 146 not started, 198 in total.**

Most equity items are Partial because ownership is typed as a percentage today. Stage 1 replaces that with a share ledger.

## B1. Company ownership and cap table

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 1.01 | Founder equity | Partial | `founderModel` | Founder: Ownership | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 1.02 | Co-founder equity | Partial | `pricedRound` | Founder: Ownership | engine.test.ts | 1 | Uses typed percentages; needs share counts; no split comparison |
| 1.03 | Shareholding | Not started |  |  |  | 1 |  |
| 1.04 | Share classes | Not started |  |  |  | 1 |  |
| 1.05 | Authorized shares | Not started |  |  |  | 1 |  |
| 1.06 | Issued shares | Not started |  |  |  | 1 |  |
| 1.07 | Outstanding shares | Not started |  |  |  | 1 |  |
| 1.08 | Treasury shares | Not started |  |  |  | 1 |  |
| 1.09 | Fully diluted shares | Not started |  |  |  | 1 |  |
| 1.10 | Ownership percentage | Partial | `founderModel` | Founder: Ownership | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 1.11 | Voting rights | Not started |  |  |  | 1 |  |
| 1.12 | Economic ownership | Not started |  |  |  | 1 |  |
| 1.13 | Share transfer | Not started |  |  |  | 1 |  |
| 1.14 | Secondary sale | Not started |  |  |  | 1 |  |

## B2. Company valuation

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 2.01 | Pre-money valuation | Partial | input only | Founder: Funding |  | 1 | Typed, not derived from post-money |
| 2.02 | Post-money valuation | Partial | `postMoney` | Founder: Funding | engine.test.ts | 1 | Not yet checked against share counts |
| 2.03 | Equity value | Not started |  |  |  | 1 |  |
| 2.04 | Enterprise value | Not started |  |  |  | 1 |  |
| 2.05 | Revenue multiple | Not started |  |  |  | 1 |  |
| 2.06 | ARR multiple | Not started |  |  |  | 1 |  |
| 2.07 | EBITDA multiple | Not started |  |  |  | 1 |  |
| 2.08 | Price per share | Not started |  |  |  | 1 |  |
| 2.09 | Implied valuation | Not started |  |  |  | 1 |  |

## B3. Equity dilution

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 3.01 | Equity dilution | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 3.02 | Founder dilution | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 3.03 | Investor dilution | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts; no pro-rata |
| 3.04 | Co-founder dilution | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 3.05 | Round dilution | Not started |  |  |  | 1 |  |
| 3.06 | Cumulative dilution | Not started |  |  |  | 1 |  |
| 3.07 | Percentage dilution | Not started |  |  |  | 1 |  |
| 3.08 | Absolute ownership change | Not started |  |  |  | 1 |  |
| 3.09 | Share dilution | Not started |  |  |  | 1 |  |
| 3.10 | Option pool dilution | Not started |  |  |  | 1 |  |
| 3.11 | Pre-money option pool | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Both pool options in the app put the pool on existing holders; uses typed percentages; needs share counts |
| 3.12 | Post-money option pool | Not started |  |  |  | 1 | The option the app calls Post-money is a different calculation; see docs/STAGE-0.md |
| 3.13 | Anti-dilution protection | Not started |  |  |  | 2 |  |
| 3.14 | Full ratchet | Not started |  |  |  | 2 |  |
| 3.15 | Weighted average | Not started |  |  |  | 2 |  |

## B4. Fundraising rounds

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 4.01 | Bootstrapping | Partial | `founderModel` | Founder: Scenarios | engine.test.ts | 1 | As a no-raise option only |
| 4.02 | Friends and Family | Not started |  |  |  | 1 |  |
| 4.03 | Pre-seed | Not started |  |  |  | 1 |  |
| 4.04 | Seed | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | One generic priced round, not named or dated |
| 4.05 | Series A | Not started |  |  |  | 1 |  |
| 4.06 | Series B | Not started |  |  |  | 1 |  |
| 4.07 | Series C | Not started |  |  |  | 1 |  |
| 4.08 | Series D and beyond | Not started |  |  |  | 1 |  |
| 4.09 | Bridge round | Not started |  |  |  | 1 |  |
| 4.10 | Extension round | Not started |  |  |  | 1 |  |
| 4.11 | Down round | Not started |  |  |  | 1 |  |
| 4.12 | Flat round | Not started |  |  |  | 1 |  |
| 4.13 | Up round | Not started |  |  |  | 1 |  |
| 4.14 | Strategic investment | Not started |  |  |  | 1 |  |
| 4.15 | Investment amount | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | One round, not saved as history |
| 4.16 | Pre-money valuation (per round) | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | One round, not saved as history |
| 4.17 | Post-money valuation (per round) | Partial | `postMoney` | Founder: Funding | engine.test.ts | 1 | One round, not saved as history |
| 4.18 | Price per share (per round) | Not started |  |  |  | 1 |  |
| 4.19 | New shares issued | Not started |  |  |  | 1 |  |
| 4.20 | Investor ownership | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 4.21 | Founder ownership after round | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 4.22 | Existing investor ownership after round | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 4.23 | ESOP allocation (per round) | Partial | `pricedRound` | Founder: Funding | engine.test.ts | 1 | Uses typed percentages; needs share counts |
| 4.24 | Dilution percentage | Not started |  |  |  | 1 |  |
| 4.25 | Cumulative dilution (per round) | Not started |  |  |  | 1 |  |
| 4.26 | Capital raised to date | Not started |  |  |  | 1 |  |
| 4.27 | Total company valuation history | Not started |  |  |  | 1 |  |

## B5. SAFE and convertible instruments

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 5.01 | SAFE | Not started |  |  |  | 2 |  |
| 5.02 | Convertible note | Not started |  |  |  | 2 |  |
| 5.03 | Valuation cap | Not started |  |  |  | 2 |  |
| 5.04 | Discount rate | Not started |  |  |  | 2 |  |
| 5.05 | Conversion price | Not started |  |  |  | 2 |  |
| 5.06 | Interest rate | Not started |  |  |  | 2 |  |
| 5.07 | Maturity date | Not started |  |  |  | 2 |  |
| 5.08 | MFN clause | Not started |  |  |  | 2 |  |
| 5.09 | Pro-rata rights | Not started |  |  |  | 2 |  |
| 5.10 | Post-money SAFE | Not started |  |  |  | 2 |  |
| 5.11 | Pre-money SAFE | Not started |  |  |  | 2 |  |
| 5.12 | Conversion dilution | Not started |  |  |  | 2 |  |
| 5.13 | Cap and discount interactions | Not started |  |  |  | 2 |  |
| 5.14 | Conversion ordering | Not started |  |  |  | 2 |  |
| 5.15 | Accrued interest | Not started |  |  |  | 2 |  |
| 5.16 | SAFE templates | Not started |  |  |  | 2 |  |

## B6. ESOP and employee equity

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 6.01 | ESOP pool | Partial | `pricedRound` | Founder: Ownership | engine.test.ts | 2 | Pool percentage only; no grants |
| 6.02 | ESOP allocation | Not started |  |  |  | 2 |  |
| 6.03 | Vesting | Not started |  |  |  | 2 |  |
| 6.04 | Cliff | Not started |  |  |  | 2 |  |
| 6.05 | Monthly vesting | Not started |  |  |  | 2 |  |
| 6.06 | Annual vesting | Not started |  |  |  | 2 |  |
| 6.07 | Exercise price | Not started |  |  |  | 2 |  |
| 6.08 | Exercise period | Not started |  |  |  | 2 |  |
| 6.09 | Unvested options | Not started |  |  |  | 2 |  |
| 6.10 | Vested options | Not started |  |  |  | 2 |  |
| 6.11 | Exercised options | Not started |  |  |  | 2 |  |
| 6.12 | Expired options | Not started |  |  |  | 2 |  |
| 6.13 | ESOP refresh | Not started |  |  |  | 2 |  |
| 6.14 | Employee dilution | Not started |  |  |  | 2 |  |

## B7. Investor rights and preference structures

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 7.01 | Liquidation preference | Not started |  |  |  | 3 |  |
| 7.02 | 1x preference | Not started |  |  |  | 3 |  |
| 7.03 | Participating preferred | Not started |  |  |  | 3 |  |
| 7.04 | Non-participating preferred | Not started |  |  |  | 3 |  |
| 7.05 | Seniority | Not started |  |  |  | 3 |  |
| 7.06 | Pari passu | Not started |  |  |  | 3 |  |
| 7.07 | Multiple liquidation preference | Not started |  |  |  | 3 |  |
| 7.08 | Conversion rights | Not started |  |  |  | 3 |  |
| 7.09 | Redemption rights | Not started |  |  |  | 3 |  |
| 7.10 | Drag-along rights | Not started |  |  |  | 3 |  |
| 7.11 | Tag-along rights | Not started |  |  |  | 3 |  |
| 7.12 | Pre-emptive rights | Not started |  |  |  | 3 |  |
| 7.13 | Reserved matters | Not started |  |  |  | 3 |  |

## B8. Exit and acquisition

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 8.01 | Exit valuation | Partial | `exitProceeds` | Founder: Ownership | engine.test.ts | 3 | Assumption the user sets |
| 8.02 | Founder exit proceeds | Partial | `exitProceeds` | Founder: Ownership | engine.test.ts | 3 | No waterfall, debt or costs |
| 8.03 | Investor exit proceeds | Partial | `modelExit` | Investor: Exits | engine.test.ts | 3 | No waterfall, debt or costs |
| 8.04 | Employee equity proceeds | Not started |  |  |  | 3 |  |
| 8.05 | Acquisition value | Not started |  |  |  | 3 |  |
| 8.06 | Secondary exit | Not started |  |  |  | 3 |  |
| 8.07 | IPO valuation | Not started |  |  |  | 3 |  |
| 8.08 | Liquidation waterfall | Not started |  |  |  | 3 |  |
| 8.09 | Equity proceeds | Not started |  |  |  | 3 |  |
| 8.10 | Debt repayment | Not started |  |  |  | 3 |  |
| 8.11 | Transaction costs | Not started |  |  |  | 3 |  |
| 8.12 | Net proceeds | Not started |  |  |  | 3 |  |

## B9. Investor returns

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 9.01 | MOIC | Done | `moic` | Investor: Overview | engine.test.ts | 3 | One company and whole portfolio |
| 9.02 | Gross MOIC | Partial | `moic` | Investor: Overview | engine.test.ts | 3 | Not named as gross |
| 9.03 | Net MOIC | Not started |  |  |  | 3 |  |
| 9.04 | IRR | Done | `irr` | Investor: Overview | engine.test.ts | 3 | Dated cash flows |
| 9.05 | Annualized return | Partial | `irr` | Investor: Overview | engine.test.ts | 3 | Covered by IRR, not shown separately |
| 9.06 | Cash-on-cash return | Not started |  |  |  | 3 |  |
| 9.07 | DPI | Not started |  |  |  | 3 |  |
| 9.08 | TVPI | Not started |  |  |  | 3 |  |
| 9.09 | RVPI | Not started |  |  |  | 3 |  |
| 9.10 | Realized return | Partial | `investorModel` | Investor: Overview | engine.test.ts | 3 | Money received is shown; gain is not |
| 9.11 | Unrealized return | Partial | `investorModel` | Investor: Overview | engine.test.ts | 3 | Estimated value is shown; gain is not |
| 9.12 | Paper gain | Not started |  |  |  | 3 |  |
| 9.13 | Loss ratio | Not started |  |  |  | 3 |  |

## B10. Startup operating finance

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 10.01 | Cash balance | Partial | `forecast` | Founder: Overview, Owner: Cash flow | engine.test.ts | 4 | No separate opening and closing record |
| 10.02 | Burn rate | Partial | `netBurn` | Founder: Overview | engine.test.ts | 4 | Net only |
| 10.03 | Gross burn | Partial | input only | Founder: Overview |  | 4 | Expenses are typed, not labelled as gross burn |
| 10.04 | Net burn | Done | `netBurn` | Founder: Overview | engine.test.ts | 4 |  |
| 10.05 | Runway | Done | `runway, cashResult` | Founder: Overview | engine.test.ts | 4 | 60 lakh case gives 12 months |
| 10.06 | Monthly recurring revenue | Not started |  |  |  | 4 |  |
| 10.07 | Annual recurring revenue | Not started |  |  |  | 4 |  |
| 10.08 | Customer acquisition cost | Not started |  |  |  | 4 |  |
| 10.09 | Lifetime value | Not started |  |  |  | 4 |  |
| 10.10 | LTV/CAC | Not started |  |  |  | 4 |  |
| 10.11 | Gross margin | Not started |  |  |  | 4 |  |
| 10.12 | Contribution margin | Partial | `ownerModel` | Owner: Pricing | engine.test.ts | 4 | Per sale, not as its own result |
| 10.13 | Operating expenses | Not started |  |  |  | 4 |  |
| 10.14 | EBITDA | Not started |  |  |  | 4 |  |
| 10.15 | Break-even point | Partial | `breakEvenUnits` | Owner: Profit | engine.test.ts | 4 | Units only |
| 10.16 | Working capital | Partial | input only | Owner: Cash flow |  | 4 | Receivables and payables lists only |
| 10.17 | Cash flow | Partial | `forecast, ownerModel` | Owner: Cash flow | engine.test.ts | 4 | Not split into operating, investing and financing |

## B11. Debt and financing

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 11.01 | Venture debt | Not started |  |  |  | 4 |  |
| 11.02 | Bank loans | Partial | `emi, loanSchedule, totalInterest` | Owner: Loans | engine.test.ts | 4 | Fixed rate only, no fees |
| 11.03 | Founder loans | Not started |  |  |  | 4 |  |
| 11.04 | Convertible debt | Not started |  |  |  | 4 |  |
| 11.05 | Interest expense | Partial | `loanSchedule` | Owner: Loans | engine.test.ts | 4 | Fixed rate only |
| 11.06 | Principal repayment | Partial | `loanSchedule` | Owner: Loans | engine.test.ts | 4 | Schedule only |
| 11.07 | Amortization schedules | Partial | `loanSchedule` | Owner: Loans | engine.test.ts | 4 | Interest and balance; no opening balance column |
| 11.08 | Repayment holidays | Not started |  |  |  | 4 |  |
| 11.09 | Balloon payments | Not started |  |  |  | 4 |  |
| 11.10 | Debt-to-equity conversion | Not started |  |  |  | 4 |  |
| 11.11 | Debt-to-equity ratio | Not started |  |  |  | 4 |  |
| 11.12 | Cost of debt | Not started |  |  |  | 4 |  |
| 11.13 | Debt servicing coverage ratio | Not started |  |  |  | 4 |  |
| 11.14 | Default scenarios | Not started |  |  |  | 4 |  |
| 11.15 | Collateral and guarantees | Not started |  |  |  | 4 |  |

## B12. Scenario simulation

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 12.01 | No fundraising | Partial | `founderModel` | Founder: Scenarios | engine.test.ts | 4 | Cash, runway, ownership and simple exit |
| 12.02 | Raise now | Partial | `founderModel` | Founder: Scenarios | engine.test.ts | 4 | As above |
| 12.03 | Raise later | Partial | `founderModel` | Founder: Scenarios | engine.test.ts | 4 | Close month; same valuation unless changed |
| 12.04 | Raise more | Partial | `founderModel` | Founder: Funding | engine.test.ts | 4 | As above |
| 12.05 | Raise less | Partial | `founderModel` | Founder: Funding | engine.test.ts | 4 | As above |
| 12.06 | Down round | Not started |  |  |  | 4 |  |
| 12.07 | Up round | Not started |  |  |  | 4 |  |
| 12.08 | Additional ESOP | Partial | `founderModel` | Founder: Overview | engine.test.ts | 4 | As above |
| 12.09 | Founder secondary | Not started |  |  |  | 4 |  |
| 12.10 | Investor secondary | Not started |  |  |  | 4 |  |
| 12.11 | Delayed exit | Partial | `investorModel` | Investor: Exits | engine.test.ts | 4 | Investor view only |
| 12.12 | Early acquisition | Not started |  |  |  | 4 |  |
| 12.13 | Hiring expansion | Partial | `hireImpact` | Founder: Hiring | engine.test.ts | 4 | No one-off hiring costs |
| 12.14 | Revenue growth | Partial | `founderModel` | Founder: Overview | engine.test.ts | 4 | Growth rate only |
| 12.15 | Cost reduction | Not started |  |  |  | 4 |  |

## B13. Advanced calculations

| ID | Item | Status | Engine function | Screen | Test | Stage | Note |
|---|---|---|---|---|---|---|---|
| 13.01 | Weighted average cost of capital (WACC) | Not started |  |  |  | 11 |  |
| 13.02 | Discounted cash flow (DCF) | Not started |  |  |  | 11 |  |
| 13.03 | Net present value (NPV) | Not started |  |  |  | 11 |  |
| 13.04 | Payback period | Not started |  |  |  | 11 |  |
| 13.05 | Capital efficiency | Not started |  |  |  | 11 |  |
| 13.06 | Return on invested capital (ROIC) | Not started |  |  |  | 11 |  |
| 13.07 | Return on equity (ROE) | Not started |  |  |  | 11 |  |
| 13.08 | Return on assets (ROA) | Not started |  |  |  | 11 |  |
| 13.09 | Enterprise value / revenue | Not started |  |  |  | 11 |  |
| 13.10 | Enterprise value / EBITDA | Not started |  |  |  | 11 |  |
| 13.11 | Pre-money and post-money ownership reconciliation | Not started |  |  |  | 1 |  |
| 13.12 | Share price appreciation | Not started |  |  |  | 11 |  |
| 13.13 | Ownership waterfall | Not started |  |  |  | 11 |  |
| 13.14 | Investor portfolio returns | Partial | `investorModel` | Investor: Overview | engine.test.ts | 3 | Combined cash flows; no fund view |
| 13.15 | Fund-level return calculations | Not started |  |  |  | 3 |  |
| 13.16 | Scenario probability weighting | Not started |  |  |  | 11 |  |
| 13.17 | Sensitivity analysis | Not started |  |  |  | 11 |  |
| 13.18 | Monte Carlo simulation | Not started |  |  |  | 11 |  |

## B14. Product modules

| No. | Module | Status | Stage | Note |
|---|---|---|---|---|
| 01 | Company Setup | Not started | 1 |  |
| 02 | Cap Table | Not started | 1 |  |
| 03 | Valuation | Not started | 1 |  |
| 04 | Fundraising | Partial | 1, 2, 4 | One priced round |
| 05 | Dilution Engine | Partial | 1, 2 | Percentage based |
| 06 | SAFE & Convertible | Not started | 2 |  |
| 07 | ESOP Management | Not started | 2 |  |
| 08 | Investor Rights | Not started | 3 |  |
| 09 | Financial Planning | Partial | 4 | Runway, forecast and hires |
| 10 | Exit Simulator | Partial | 3 | Simple exit only |
| 11 | Investor Returns | Partial | 3 | MOIC and IRR |
| 12 | Scenario Comparison | Partial | 4, 11 | Compares three; four required |
| 13 | Financial Reports | Partial | 5 | PDF only |
| 14 | Audit & Validation | Partial | Every stage | Formula panel exists; no ledger reconciliation |
| 15 | Profit Distribution | Not started | 6 |  |
