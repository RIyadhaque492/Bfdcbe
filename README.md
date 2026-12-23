# BFDC Accounting — Next.js + REST API + Neon (PostgreSQL)

A full port of the Laravel "BFDC_Accounting" system to **Next.js 14 (App Router) · Node.js REST API · Neon Postgres**, ready for **Vercel**.
Your existing data (9,268 vouchers, 47,216 entries, 7,986 collections, 1,471 parties, users …) imports as it is, and existing passwords keep working.

## 1. What is included

| Area | Pages (sidebar) | REST endpoints |
|---|---|---|
| Login / roles | Login, Profile (change password), Users, Activity Logs | `POST /api/auth/login · logout · password`, `GET /api/auth/me`, `/api/users`, `/api/activity-logs` |
| Dashboard | FY selector, KPIs, monthly chart, top heads, recent vouchers | `GET /api/dashboard?fy=2025-2026` |
| Vouchers | Voucher Entry (DR/CR lines), Voucher Searching, view/print, edit, approve/reject/cancel, Approval Queue, Journal merge | `/api/vouchers`, `/api/vouchers/:id`, `POST /api/vouchers/:id/{approve,reject,cancel,done,pending}`, `POST /api/vouchers/merge-journals` |
| Collections | Collection Entry, Collections list, **Cash Collection Voucher** (merge into receipt voucher) | `/api/collections`, `/api/collections/:id`, `POST /api/collections/merge` |
| Account setup | Subsidiary / Control accounts, Account Heads, Parties, Office Chief, Cost Centers, Link Heads, Tax/VAT Rates | `/api/r/{subsidiary-accounts,control-accounts,account-heads,parties,office-chiefs,cost-centers,link-heads,tax-rates}` |
| Reports (22) | Chart of Accounts, Trial Balance, Account Head / Control / Subsidiary / Party / All-party ledgers, Control Summary & Balance, Trading, Profit & Loss, Balance Sheet, Bank Book, Voucher By Date, Cancelled Vouchers, Profit Margin, AR/AP Aging, Party Outstanding, MIS, Tax/VAT, Budget vs Actual, Data Integrity Check | `GET /api/reports/:name?start_date=&end_date=` |
| Advanced | Invoices (+payments), Budget Entry, Fixed Assets (+yearly depreciation, categories), Advances (+settlements), Cheque books & leaves, Bank Reconciliation, Period Locking, Year-End Closing | `/api/invoices`, `/api/r/{budgets,fixed-assets,advances,cheques,…}`, `/api/fixed-assets/depreciate`, `/api/cheque-books`, `/api/bank-statements`, `/api/period-locking`, `/api/year-end` |
| Extras | Saved Filters, Scheduled Reports (stored), Batch Import (CSV paste, with test-only mode) | `/api/r/saved-filters`, `/api/r/scheduled-reports`, `POST /api/batch-import` |

Every list has search + paging, tables export to CSV, and any page prints to PDF through the browser (Print / PDF button).

**Roles (same rules as the Laravel app):** `super_admin` = everything incl. delete, users, year-end · `admin` = create + edit · `employee` = create only (their vouchers wait in the Approval Queue).

## 2. Deploy — step by step

### A. Neon
1. Create a project at <https://neon.tech>. Copy the **pooled** connection string (Dashboard → Connection Details).

### B. Run it locally first (recommended)
```bash
npm install
cp .env.example .env.local        # paste DATABASE_URL, set JWT_SECRET (openssl rand -base64 48)
npm run db:migrate                 # creates all tables + indexes in Neon
npm run db:import -- /path/to/bfdc_new_db.sql --truncate   # loads your old data (add --dry to only test-parse)
npm run dev                        # http://localhost:3000
```
Sign in with an existing account (the 3 users from the old database; passwords unchanged).
Forgot one? `npm run user:set-password -- you@example.com NewPassword123 super_admin`.

### C. Vercel
1. Push this folder to a GitHub repository (the `.gitignore` already excludes `.env*` and `*.sql` — **never commit the database dump, it contains password hashes**).
2. Vercel → *Add New Project* → import the repo (Framework: Next.js is auto-detected).
3. Add Environment Variables: `DATABASE_URL` (Neon pooled string) and `JWT_SECRET` (long random string).
4. Deploy. `vercel.json` pins the region to Singapore (`sin1`, closest to Bangladesh) — put your Neon project in AWS Singapore too for speed.

## 3. How the accounting model works (unchanged from Laravel)
* Hierarchy: **Subsidiary A/C → Control A/C → Account Head**. Vouchers store lines in `voucher_entries(account_name, cr_dr, amount)`; the link to an account is its **name** (`ac_head.ac_head_name_eng`). The head setup page therefore blocks duplicate names and cascades a rename to all vouchers.
* Voucher numbers are `p_`, `r_`, `j_`, `a_`, `adj_` + number; auto-numbered if left blank.
* Only vouchers with status `Pending` or `Done` count in reports; `Multiple` (merged parent) and `Cancelled` are excluded.
* Receivable parties: the *Bills Receivable …* accounts, grouped by `vouchers.party`.
* Fiscal year = 1 July – 30 June (`2025-2026`).

## 4. Things to know about YOUR data (found while testing against the dump)
* **5 vouchers have Debit ≠ Credit** (e.g. `r_1721` is out by ৳4,000,000; `j_47`, `j_265`, `r_1980`, `r_1950`). Reports → *Data Integrity Check* lists them so you can correct them.
* **Opening balances on account heads do not net to zero** (≈ ৳49.9 million net debit), so a Balance Sheet cannot balance until a capital/opening-equity head absorbs it. The Balance Sheet shows the difference instead of hiding it.
* Reports compute **opening balances automatically** (head opening balance + all earlier vouchers), so the Trial Balance now shows Opening / Debit / Credit / Closing.
* `Balance Sheet` is "as at the end date" (cumulative), which is the accounting-correct way.

## 5. Not ported / different on purpose
* **File attachments**: Vercel has no persistent disk. Use Vercel Blob or S3 if you need uploads (the `attachments` table is imported).
* **Scheduled reports** are stored, but e-mailing needs a mail provider + a Vercel Cron route.
* **PDF**: via the browser's Print → Save as PDF (print styles included).
* UI is English only.

## 6. Honest testing notes
Verified offline: all 67 source files compile; every page server-renders; the importer parses your dump exactly (9,268 vouchers / 47,216 entries); and the report queries, voucher rules (balance, duplicates, locking, approval, merges, cascades) and ~70 REST calls run correctly against a copy of your real data.
**Not possible in my sandbox:** `next build` itself, the live Neon connection and Vercel. Please run `npm install && npm run build` once locally; if anything unexpected appears, send me the message.

## 7. Project layout
```
app/            pages (App Router) + app/api/** REST routes
components/     UI (shell, tables, forms, screens/*)
lib/            db.js (Neon), auth.js, accounting.js (reports), vouchers.js (rules), resources.js (generic CRUD)
db/schema.sql   PostgreSQL schema      scripts/  migrate / import-dump / set-password
```

## 8. Troubleshooting: "I imported my data but I see nothing"
1. Sign in as Super Admin and open **Administration → System Status**. It lists the number of rows in every table and the vouchers per fiscal year.
   * Tables show `MISSING` → run `npm run db:migrate`.
   * `vouchers` is 0 → the import has not been done: `npm run db:import -- yourdump.sql --truncate`.
2. The Dashboard and reports open on the **fiscal year that has data**. If your newest voucher is older than today, pick the right year in the fiscal-year box (the box shows how many vouchers each year has).
3. `Voucher Searching` shows vouchers of every year.
4. The importer reads **both** structures. A dump with `vouchers` / `voucher_entries` loads directly. A dump of the OLD structure (`voucher_entry`, `collection_entry`, `daily_data` …) is detected and converted automatically (the JSON debit/credit lines become rows). Run `npm run db:import -- file.sql --dry` first: it prints what it found and what it will import.
