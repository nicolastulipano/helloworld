# Comparative Balance Sheet Suitelet

A NetSuite Suitelet that reproduces the section layout of the native standard
Balance Sheet report (Assets / Liabilities / Equity, indented accounts under
Current Assets / Fixed Assets / Other Assets / Current Liabilities /
Long-Term Liabilities / Equity, subtotals, grand totals) and adds self-service
**comparative reporting between any two arbitrary "as of" dates**, with
Variance $ and Variance % columns and a CSV export — something the native
Financial Report Builder only supports through saved, pre-configured report
columns (relative periods, not two ad hoc dates chosen at run time).

## Why custom code (Decision Framework)

1. **Native field/form/record config** — no.
2. **SuiteFlow workflow** — no, this is a reporting/UI need, not a record process.
3. **Saved search / report / SuiteAnalytics workbook** — NetSuite's native
   Balance Sheet **does** support comparison columns (Reports > Financial >
   Balance Sheet > Customize > Columns, using relative period offsets like
   "1 period before" or a custom date range). If your comparison dates are
   fixed/recurring (e.g., always "this month end vs. last month end"), **use
   the native report** — it's fully supported, audited by NetSuite, and
   requires no code. This Suitelet is for **ad hoc, self-service comparison
   between any two dates a user picks at run time** (e.g., board reporting,
   "show me today vs. this date six weeks ago"), which the native column
   picker doesn't do without editing the saved report each time.
4. **Marketplace SuiteApp** — several financial reporting SuiteApps offer this;
   evaluate cost/vendor trade-off if this becomes a recurring need beyond one
   Suitelet.
5. **Custom SuiteScript** — warranted for the ad hoc/self-service use case
   above.

## Files

```
src/
├── lib/
│   ├── cbs_constants.js   — field IDs, account type groupings, section layout
│   ├── cbs_data.js        — SuiteQL data engine (balances as of a date, net income, fiscal year lookup)
│   └── cbs_render.js      — HTML table + CSV rendering
└── suitelet/
    └── cbs_comparative_balance_sheet_sl.js  — entry point (form + report assembly)
```

## How it works

- **Balances are cumulative since account inception**, computed via SuiteQL
  against `transactionAccountingLine` filtered to `posting = 'T'` and
  `trandate <= <as-of-date>`, grouped by account. This is how balance sheet
  accounts (Asset/Liability/Equity) work — unlike an income statement, there's
  no period reset.
- **Net Income** for the equity section is calculated dynamically for the
  current (not-yet-closed) fiscal year: Income/COGS/Expense/OthIncome/OthExpense
  postings from the fiscal-year start (looked up via the `accountingperiod`
  table) through the as-of date. This mirrors how the native report shows an
  open year's net income before it's closed to Retained Earnings.
- **Two date columns** (primary "As Of Date" + optional "Compare To Date")
  render side by side, with Variance $ / Variance % columns when both are
  present.
- **Sign convention**: `transactionAccountingLine.amount` is assumed
  debit-positive (`amount = debit − credit`). Asset balances are used as-is;
  liability/equity/income-statement balances (credit-normal) are sign-flipped
  for display. This is the standard convention used in community SuiteQL
  trial-balance patterns, but it is not guaranteed for every account
  configuration — **reconcile against the native Balance Sheet in sandbox
  before trusting the numbers** (the report itself displays a red
  out-of-balance warning if Total Assets ≠ Total Liabilities & Equity, which
  is a good sanity check).

## Deployment

1. Upload the three files under `src/` to the File Cabinet, preserving the
   relative folder structure (e.g. `SuiteScripts/comparative-balance-sheet/lib/...`
   and `.../suitelet/...`) — the `define()` dependency paths
   (`../lib/cbs_constants` etc.) are relative and expect `lib/` and `suitelet/`
   as siblings. Alternatively, deploy via SuiteCloud Development Framework
   (SDF) if this account uses source-controlled SDF projects.
2. Create a new **Script** record (Customization > Scripting > Scripts > New)
   of type **Suitelet**, pointing to `cbs_comparative_balance_sheet_sl.js`.
3. Create a **Script Deployment**:
   - Set **Status** to Released/Testing as appropriate.
   - Restrict **Audience/Roles** to roles that should see full GL balances —
     this Suitelet exposes complete Balance Sheet data, so scope it the same
     way you would the native financial reports (e.g., Administrator,
     Controller, CFO). Do not deploy to a broad "All Roles" audience.
4. Add the deployment URL to a dashboard shortcut, custom menu, or center tab
   as desired.

⚠️ **Placeholder field IDs** — all `custpage_cbs_*` field IDs are safe
defaults chosen for this script and don't collide with standard fields, but
verify no naming conflicts exist in your account before deploying. Account
type internal IDs (`Bank`, `AcctRec`, `FixedAsset`, etc.) and the primary
accounting book ID (`1`) should also be verified per the inline comments in
`cbs_constants.js`.

## Caveats

- **Multi-Book Accounting**: filters to `accountingbook = 1` (assumed primary
  book). If your account uses Multi-Book Accounting and the primary book's ID
  differs, or you need a secondary book's balances, update
  `PRIMARY_ACCOUNTING_BOOK_ID` in `cbs_constants.js` or extend the Suitelet
  with a book selector.
- **OneWorld / consolidation**: the Subsidiary filter (shown only when the
  `SUBSIDIARIES` feature is enabled) filters `transactionLine.subsidiary`,
  which is correct for a single subsidiary's local-currency balances. This
  does **not** perform currency translation/consolidation or intercompany
  elimination the way NetSuite's consolidated financial reports do — for a
  true consolidated, multi-currency comparative Balance Sheet, extend the
  data engine accordingly or fall back to the native report's consolidation
  engine.
- **Governance**: each date column costs ~2 `query.runSuiteQL()` calls
  (~20 units); two columns ≈ 40 units, well within a Suitelet's online
  governance limit. If you extend this to more than 2 comparison columns,
  governance scales linearly — fine for interactive use, but consider
  `N/cache` if the same date is requested repeatedly.
- **Fiscal year lookup fallback**: if no accounting period covers the as-of
  date (e.g., periods not yet created for a future date), Net Income falls
  back to calendar-year Jan 1 as fiscal year start and logs an audit-level
  warning — check the script execution log for `CBS: fiscal year lookup
  fallback` if Net Income looks wrong.
- **Permissions**: the deployment role needs access to Transactions and
  Accounts (read) at minimum; SuiteQL respects record-level permissions of
  the executing role/context.
- Not tested against real account data — **run in sandbox first** and
  reconcile every section subtotal against the native Balance Sheet report
  for the same date(s) before using this for any external/audited reporting.
