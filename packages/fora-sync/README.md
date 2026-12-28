# @vacationpro/fora-sync

Playwright-based sync between the Fora advisor portal and the Supabase
`quote_requests` table.

Fora has no public API, so this package drives the advisor dashboard in
Chromium. Milestone 1 scope is scaffold + interactive login + a surface-map
walkthrough — no scraping or writes to Supabase yet.

## Requirements

- Node.js 20+
- Chromium (installed on first run via `npx playwright install chromium`)

## Setup

```bash
cd packages/fora-sync
npm install
npx playwright install chromium
cp .env.example .env   # fill in optional values; none are required for milestone 1
```

## Scripts

| Script | What it does |
| --- | --- |
| `npm run fora:login` | Opens headed Chromium at the Fora portal. Sign in manually (including 2FA). Press Enter in the terminal when you reach the authenticated dashboard. `storageState` is written to `.auth/fora.json`. |
| `npm run fora:whoami` | Loads `.auth/fora.json` in headless mode, hits the portal root, and prints the account/email it detects. Exits non-zero if the session is expired. |
| `npm run fora:explore` | Headed browser plus XHR/fetch logging. Click through bookings, commissions, clients. Press Enter when done; a digest of captured endpoints lands in `.explore/xhr-*.json` for use filling in `docs/fora-portal-map.md`. |
| `npm run typecheck` | `tsc --noEmit`. |

## Environment variables

Nothing is required to log in — Playwright drives a real browser and you
enter credentials by hand. The following are documented for future milestones:

| Name | Purpose | Required now? |
| --- | --- | --- |
| `FORA_PORTAL_URL` | Override the portal root (defaults to `https://advisor.fora.travel`). | No |
| `SUPABASE_URL` | Supabase project URL (project ref `poftthmqttoomarubxkf`). | No — milestone 2+ |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase service-role key for writing to `quote_requests`. | No — milestone 2+ |

## Security

**`.auth/fora.json` contains a live Fora session (cookies + local storage) for
the account that logged in.** It is equivalent to a password + a passed 2FA
challenge. Treat it like a secret:

- `.auth/` is in `.gitignore` (both the root repo and this package) — do not
  override.
- Never paste its contents into logs, screenshots, PRs, or chat.
- Delete the file if the machine is shared or if the session should be revoked;
  Fora will not know it was deleted, but re-running `fora:login` creates a
  fresh one.
- `.env` holds Supabase keys for later milestones and is also git-ignored.

## Target Supabase schema

Reconciles into `quote_requests` in project `poftthmqttoomarubxkf`:

```
reference, email, supplier,
booking_value, commissionable_amount,
expected_commission, actual_commission,
commission_status, commission_paid_on,
booked_at, travel_start, travel_end, status
```

Column-to-source mapping lives in `docs/fora-portal-map.md` and is finalized
during the surface-map walkthrough.

## Milestone plan

- **Milestone 1 (this PR):** scaffold, interactive login, whoami health check,
  explore script, surface-map template.
- **Milestone 2 (next):** first real scraper, driven by the surface map.
- Later: commission reconciliation writes, scheduled runs, delta detection.
