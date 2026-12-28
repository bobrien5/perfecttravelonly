# Fora advisor portal — surface map

Status: **in-progress**. Derived from a captured XHR session on 2026-12-22
(`.explore/payloads-1797951520582.json`, 51 endpoints). Portal talks to
`https://api.fora.travel`. All reads are REST+JSON; paginated list endpoints use
`?limit=&offset=` + `{count,next,previous,results}`.

## Endpoint Inventory

| Endpoint | Returns | Sample count |
|---|---|---|
| `GET /v1/profile/` | advisor profile object | 1 |
| `GET /v1/profile/onboarding/` | onboarding step array | 4 |
| `GET /v1/trips/` | paginated trips (list view) | 3 |
| `GET /v1/trips/{uuid}/` | trip detail w/ quotes, itineraries, inquiries | 2 |
| `GET /v1/trips/{uuid}/bookings/` | `{bookings, timeline}` | 2 |
| `GET /v1/trips/summaries/` | KPI tiles for dashboard | 1 |
| `GET /v1/trips/pipeline/` | kanban grouping `{pipeline:[{stage,trips,...}]}` | 1 |
| `GET /v1/booking-drafts/` | array of in-progress booking drafts | 0 |
| `GET /v1/booking-revision-requests/` | paginated revision requests | 0 |
| `GET /v2/commissions/` | paginated commission records | 0 |
| `GET /v2/commissions/summaries/` | commission totals by status | 1 |
| `GET /v2/clients/all/?type=all` | compact client list (incl. type=lead) | 4 |
| `GET /v2/clients/{uuid}/` | full client/contact record | 1 |
| `GET /v1/trip-reasons/` | enum: 35 trip-reason slugs | 35 |
| `GET /v1/currencies/` | currency list | 28 |
| `GET /v1/notifications/unread-count/` | `{count}` | 1 |
| `GET /v1/payments/unmatched/totals/` | `{open, unmatched, resolved}` | 1 |
| `GET /v1/cruise/upcoming-payments/` | paginated upcoming cruise payments | 0 |
| `GET /v2/training/groups/` | advisor training catalog | 2 |
| `GET /v1/users/certifications/` | current cert level + levels | 1 |
| `GET /v2/banners/` | announcement banners | 0 |
| `GET /v1/supplier-alerts/` | paginated supplier alerts | 0 |
| `GET /v1/supplier-database/suppliers/{uuid}/` | supplier (hotel/cruise/tour) record | 1 |
| `GET /v1/suppliers/{uuid}/media/` | supplier media library | 27 |
| `GET /v1/suppliers/{uuid}/reviews/` | supplier reviews summary | 1 |
| `GET /v1/advisor-supplier-reviews/` | paginated advisor-written reviews | 11 |
| `GET /v1/notes/?supplier_id=...` | advisor notes on supplier | 0 |
| `GET /v2/user-supplier-list/{uuid}/suppliers/` | advisor-curated lists | 6×7 |
| `GET /v1/promotional-list/` | marketing carousels | 6 |
| `GET /v1/location-ids/?location_type=country` | geo lookup | 250 |
| `GET /v1/search-history/` | advisor's recent searches | 6 |
| `POST /v1/search-history/` | append search | — |
| `POST /v1/trips/` | create new trip | — |
| `POST /v1/supplier/rate/` | fetch live rate quote | — |
| `POST /v2/supplier-database/suppliers/{uuid}/rates/` | rate preview | — |
| `GET /v1/quotes/attribute-config/` | quote field metadata (per rate provider) | 6 |
| `GET /v1/deals/free-night/` | free-night deal lookup | 1 |
| `GET /v1/user/onboarding-tasks/` | onboarding tasks | 1 |
| `GET /v1/user-preferences/?namespace=...` | advisor UI prefs | 1 |

## Quote Request Mapping

**Verdict: a "quote request" in Fora corresponds to a `Trip` whose detail
payload contains one or more `quotes[]` entries, typically with
`stage ∈ {inquiry, planning}` and `quote_count > 0`.**

Justification:

- Fora's data model is trip-first, not booking-first. The list `GET /v1/trips/`
  returns rows with `quote_count` and a `commission_summary.draft_*` block —
  i.e. the trip is the parent envelope that holds quotes and eventually bookings.
- `GET /v1/trips/{uuid}/` includes a `quotes: [{bookable_quote_id, status,
  quoted_rates_count, active_rates_count, hero_image_id, client, ...}]` array.
  Each element is one proposed itinerary/rate set the advisor built for a client.
- The `pipeline` endpoint groups trips by `stage` with `inquiry` as the first
  bucket — matching the "inbound quote request" concept.
- There is **no** standalone `/v1/quote-requests/` endpoint; `/v1/booking-drafts/`
  is empty and represents in-progress *booking* workflow, not pre-sale quoting.

Working definition for VacationPro: a quote request = `(trip, client, status,
quote_count>0 OR stage='inquiry')`. Pull the detail payload to enumerate
individual `quotes[]`.

## Core Entity Schemas

### `GET /v1/trips/` (list row)

| field | type | notes |
|---|---|---|
| id | uuid | PK |
| name | string | e.g. "Jeremiah Cook - Los Cabos New Year's" |
| start_date / end_date | date | nullable when `dates_estimated=true` |
| reasons | array | slugs from `/v1/trip-reasons/` |
| clients | array<object> | `{id, first_name, last_name, type, display_name, source}` |
| commission_summary | object | `{total_value, advisor_value, draft_commission, draft_commissionable_value}` |
| booking_summary | object | `{total, draft_total, canceled_total, supplier_types}` |
| stage | enum string | `inquiry` \| `planning` \| `booked` \| `completed` (observed) |
| status | enum string | `upcoming` \| `completed` (observed) |
| image | array | hero images |
| num_nights | number | |
| dates_estimated | boolean | |
| auto_sync_dates | boolean | |
| quote_count | number | drives quote-request detection |
| calendar_event | object | `{id, color}` |
| destinations | array<string> | display names |
| structured_destinations | array<object> | `{location_id, display_name, latitude, longitude, location_type, day_ranges, ...}` |
| total_budget_max | number \| null | |
| nightly_budget | number \| null | |
| group_type | string \| null | |
| details_modified_at | datetime | last edit |

### `GET /v1/trips/{uuid}/` (detail — superset)

All list fields plus:

| field | type | notes |
|---|---|---|
| bookings | array | denormalized bookings (full list at bookings endpoint) |
| should_show_faye | boolean | insurance upsell |
| dmc_recommendations | object \| null | |
| quotes | array<object> | `{bookable_quote_id, client, name, created_at, updated_at, hero_image_id, hero_image_caption, quoted_rates_count, status, active_rates_count}` |
| itineraries | array | |
| client_invoices | array | |
| inquiries | array | inbound client inquiries (pre-trip) |
| intake_form_sessions | array | |
| lost_reasons | array | |
| counts | object | `{itineraries, quotes, service_fees, notes, attachments}` |
| total_cost | string (decimal) | |

### `GET /v1/trips/{uuid}/bookings/`

Returns `{bookings: array, timeline: {id, content}}`. `bookings[]` was empty in
captured sample; schema inferred from `trips/` detail `booking_summary`:
each booking record will carry supplier type, draft/canceled/booked status,
commission figures.

### `GET /v2/clients/all/` (list row — "contact" compact)

| field | type |
|---|---|
| id | uuid |
| first_name / last_name / middle_name | string \| null |
| preferred_name / prefix / suffix | string \| null |
| type | enum: `lead` \| `client` (observed) |
| display_name | string |
| do_not_contact | boolean |
| is_minor | boolean |

### `GET /v2/clients/{uuid}/` (full contact)

| field | type | notes |
|---|---|---|
| id | uuid | |
| first_name, last_name, display_name | string | |
| phone_numbers | array | `{id, phone_number, number_type, client}` |
| emails | array | `{id, email, email_type, client}` |
| addresses | array | `{id, label, country_id, country_name, state, city, address, address_additional, zip_code, client}` |
| relationships | array | linked clients |
| trip_count | number | |
| bookings_count | number | |
| invoice_count | number | |
| commissions_payable | string (decimal) | |
| total_commissionable_bookings_usd | string (decimal) | |
| type | enum: `lead` \| `client` | |
| status | enum string | observed: `new_lead` |
| source | string | observed: `manual` |
| advisor | number | advisor numeric id |
| location / current_location / residence_location | string \| null | |
| pronouns, gender, ktn, passport_sex | string \| null | |
| allergies_and_diet, loyalty_programs, cards, preferred_airports, accessibility_needs | array | |
| communication_preference, seat_preference, drink_preference | string \| null | |
| waiting_on_client, do_not_contact, is_flight_ready | boolean | |
| next_steps, additional_information | string \| null | |
| referrer_contact, referrer_name | string \| null | |
| emergency_contact, organization | object \| null | |
| latest_intake_form_response | object \| null | |
| first_viewed_at | datetime \| null | |
| created_at | datetime | |
| dates | array | key dates (birthday, anniversary, etc.) |
| booking_preferences, custom_preferences | array | |

### `GET /v2/commissions/`

`{count, next, previous, results[]}` — sample empty (advisor is new). Fields
TBD on a populated account; likely mirrors trip booking rows.

### `GET /v2/commissions/summaries/`

| field | type |
|---|---|
| commissions | number |
| commission | number \| null |
| commissionable_value | number \| null |
| draft_commissionable_value | number |
| draft_commission | number |
| total_draft_bookings_count | number |
| Booked | number |
| Canceled | number |
| Completed | number |
| Traveling | number |

### `GET /v1/booking-drafts/`

Array (empty in sample). In-progress booking workflow state; schema deferred.

### `GET /v1/profile/`

| field | type | notes |
|---|---|---|
| id | number | advisor internal id (88803) |
| uuid | uuid | |
| first_name, last_name, email, personal_email, username, phone, photo | string | |
| is_social_account, is_entity_account, is_entity, enable_2fa, has_customer, is_onboarded, show_onboarding, is_gated, is_desk, has_payout_vault, has_tax_vault, uses_portal_bank_account, trips_pipeline_automation_enabled, client_invoice_agreement_accepted, needs_payout_method, opted_into_leads, completed_leads_tutorial, hide_onboarding | boolean | |
| entity_name, entity_advisor_title | string | |
| timezone | string | tz name |
| country_id | number | |
| country | object | `{id, text, code}` |
| address, address_additional, city, state, postal_code | string | |
| roles | array | `{name, slug}` |
| registration_date | date | |
| date_joined, verified_at, onboarding_completed_at | datetime | |
| onboarding_checklist | array | `{id, name, checklist_url, checklist_url_button_name, is_checked}` |
| contracts | array | `{id, name, description, link, status, date_assigned, end_date}` |
| crm_ids | array | `{id, advisor_to_crm_id, label, value}` |
| commission_plan | object | `{id, name, description, products}` |
| default_currency | string | e.g. `USD` |
| referral_code | string | |
| verification_status | string | e.g. `verified` |
| trips_default_view | string | e.g. `kanban` |
| leads_access | object | `{eligible, certification_eligible, sales_accelerator_completed, clp_onboarding_attended, opted_into_leads_at}` |
| certification_type_id, cohort_id, cohort_version, advisor_brands | varies | |
| pending_agreement_ids | array | |

## Proposed Supabase Tables

```sql
-- Fora source-of-truth mirror. Every table stores the full upstream JSON in `raw`
-- so new fields don't require schema changes. `fora_id` uses TEXT because Fora
-- mixes uuid (trips, clients) and integer (advisor profile.id) primary keys.

create table if not exists fora_trips (
  id              uuid primary key default gen_random_uuid(),
  fora_id         text not null unique,                 -- /v1/trips/{uuid}
  advisor_fora_id text not null,                        -- /v1/profile.uuid
  name            text,
  stage           text,                                 -- inquiry|planning|booked|completed
  status          text,                                 -- upcoming|completed|...
  start_date      date,
  end_date        date,
  num_nights      integer,
  quote_count     integer not null default 0,
  destinations    text[],
  client_fora_ids text[],                               -- denormalized for quick join
  total_budget_max numeric,
  nightly_budget   numeric,
  details_modified_at timestamptz,
  raw             jsonb not null,                       -- full trip detail payload
  fetched_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index fora_trips_stage_idx on fora_trips(stage);
create index fora_trips_advisor_idx on fora_trips(advisor_fora_id);
create index fora_trips_quote_count_idx on fora_trips(quote_count) where quote_count > 0;

create table if not exists fora_contacts (
  id              uuid primary key default gen_random_uuid(),
  fora_id         text not null unique,                 -- /v2/clients/{uuid}
  advisor_fora_id text not null,
  type            text,                                 -- lead|client
  status          text,                                 -- new_lead|...
  display_name    text,
  first_name      text,
  last_name       text,
  primary_email   text,
  primary_phone   text,
  source          text,
  trip_count      integer,
  bookings_count  integer,
  do_not_contact  boolean,
  raw             jsonb not null,
  fetched_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index fora_contacts_advisor_idx on fora_contacts(advisor_fora_id);
create index fora_contacts_email_idx on fora_contacts(lower(primary_email));

create table if not exists fora_bookings (
  id              uuid primary key default gen_random_uuid(),
  fora_id         text not null unique,                 -- booking id from trip bookings endpoint
  trip_fora_id    text not null references fora_trips(fora_id) on delete cascade,
  advisor_fora_id text not null,
  supplier_type   text,
  supplier_name   text,
  status          text,                                 -- booked|draft|canceled|completed
  booked_at       timestamptz,
  travel_start    date,
  travel_end      date,
  total_amount    numeric,
  currency        text,
  raw             jsonb not null,
  fetched_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index fora_bookings_trip_idx on fora_bookings(trip_fora_id);
create index fora_bookings_status_idx on fora_bookings(status);

create table if not exists fora_commissions (
  id              uuid primary key default gen_random_uuid(),
  fora_id         text not null unique,                 -- commission record id
  booking_fora_id text,                                 -- nullable until linked
  advisor_fora_id text not null,
  status          text,                                 -- draft|Booked|Traveling|Completed|Canceled
  commissionable_value numeric,
  commission_amount    numeric,
  currency        text,
  paid_on         date,
  raw             jsonb not null,
  fetched_at      timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index fora_commissions_booking_idx on fora_commissions(booking_fora_id);
create index fora_commissions_status_idx on fora_commissions(status);

create table if not exists fora_sync_runs (
  id            uuid primary key default gen_random_uuid(),
  started_at    timestamptz not null default now(),
  finished_at   timestamptz,
  status        text not null default 'running',       -- running|success|failed|partial
  advisor_fora_id text,
  endpoints_hit integer not null default 0,
  records_upserted integer not null default 0,
  error_message text,
  raw           jsonb                                   -- per-endpoint counters, timings, next cursors
);
create index fora_sync_runs_started_idx on fora_sync_runs(started_at desc);
```

Notes:

- `fora_id` typed as `text` not `uuid` because advisor profile.id is numeric and
  some child resources may follow suit; normalizing to text keeps joins uniform.
- Every table has `raw jsonb` so new Fora fields never block ingestion.
- `fora_trips.client_fora_ids` is denormalized from `trips.clients[].id` so a
  single index serves "trips for client X".
- No RLS policies here — add in a follow-up migration once we know whether these
  are advisor-owned rows (tenant = advisor) or shared (multi-tenant workspace).

## Open Questions

- The `/v2/commissions/` and `/v1/trips/{uuid}/bookings/` samples were empty on
  this advisor. We need a populated account (or impersonation) to confirm the
  actual booking and commission row schema before locking column names.
- Is a `quote` an independent record (bookable_quote_id) we should promote to
  its own `fora_quotes` table, or is it always an embedded child of a trip?
  Current schema treats quotes as `trip.raw.quotes`; splitting is cheap later.
- Pagination guarantees: `/v1/trips/?ordering=-email_captured,-created_at` hints
  that trip ordering can shift between calls. Do we need cursor-based sync
  (e.g. `updated_since`) or is full re-list acceptable at current volumes?
- Rate limits and auth lifetime — session capture worked once; no observed
  signals (CSRF header, bearer token in `Authorization`) were logged. Need
  to confirm how to refresh without a fresh manual login.
- Can we subscribe to a webhook or event feed, or is polling the only option?
  `/v1/notifications/unread-count/` exists but we haven't seen the actual
  notifications feed endpoint yet.
