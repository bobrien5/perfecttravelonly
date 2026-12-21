# Fora advisor portal — surface map

Status: **draft / stub**. This document is a template. Fora has no public API, and
the scaffold was built without a logged-in session (storageState is user-captured).
Fill this in after running `npm run fora:login` followed by `npm run fora:explore`,
which captures every XHR/fetch call Chromium makes during a hands-on walk of the
portal and writes a JSON digest to `.explore/xhr-*.json`.

For each page: record the URL, what data it shows, and — most importantly —
whether the data arrives as server-rendered HTML or via an XHR/fetch call. XHR
endpoints are usually JSON and vastly easier to scrape reliably than DOM.

Portal root (assumed): `https://advisor.fora.travel`. Confirm during walkthrough.

---

## Pages to document

### 1. Dashboard / home

- URL: `TODO`
- Purpose: landing after login
- Data visible: TODO (recent bookings, YTD commission, etc.)
- Render mode: `TODO server | xhr`
- Relevant XHR endpoints: TODO
- Notes: use this to confirm `fora:whoami` sees the right account.

### 2. Bookings — list

- URL: `TODO` (e.g. `/bookings`)
- Purpose: paginated list of all bookings
- Columns of interest: reference, client, supplier, booked_at, travel_start,
  travel_end, status, booking_value, commission_status
- Render mode: `TODO`
- Relevant XHR endpoints: TODO (grab from Network tab — look for JSON arrays)
- Pagination mechanism: TODO (query string? cursor? infinite scroll?)
- Filters available: TODO (status, date range, supplier)
- Maps to `quote_requests` columns: reference, supplier, booking_value,
  booked_at, travel_start, travel_end, status

### 3. Booking — detail

- URL pattern: `TODO` (e.g. `/bookings/:id`)
- Purpose: everything about one booking
- Data visible: TODO (commissionable_amount, expected_commission,
  actual_commission, commission_paid_on, client details, supplier)
- Render mode: `TODO`
- Relevant XHR endpoints: TODO
- Maps to `quote_requests` columns: commissionable_amount, expected_commission,
  actual_commission, commission_status, commission_paid_on

### 4. Commission report

- URL: `TODO`
- Purpose: payouts over time
- Date-range controls: TODO
- Export availability: TODO (CSV? PDF?) — if CSV, prefer that over scraping
- Render mode: `TODO`
- Relevant XHR endpoints: TODO
- Maps to `quote_requests` columns: actual_commission, commission_status,
  commission_paid_on

### 5. Clients

- URL: `TODO`
- Purpose: CRM-style list
- Fields visible: TODO (name, email, phone, upcoming bookings)
- Render mode: `TODO`
- Relevant XHR endpoints: TODO
- Maps to `quote_requests` columns: email (join key)

### 6. Any other relevant surface

TODO: trip search, supplier portal, documents, messages, etc.

---

## XHR/fetch digest

After `npm run fora:explore`, paste the top entries from `.explore/xhr-*.json` here,
grouped by host. Prefer any endpoint on `advisor.fora.travel` or a backing
`api.*` host — those are the scraping targets for milestone 2.

```
TODO
```

## Auth / session notes

- Session storage: TODO (cookies? localStorage? both?)
- Observed session lifetime: TODO
- 2FA re-prompt frequency: TODO
- Any anti-bot signals (Cloudflare Turnstile, hCaptcha, device fingerprinting):
  TODO

## Open questions for milestone 2

- TODO: is there a JSON endpoint that returns all bookings for the advisor?
- TODO: are commission events exposed as a feed, or only derivable from the
  booking detail view?
- TODO: pagination strategy — stable cursor vs offset?
- TODO: rate limiting — what's safe?
