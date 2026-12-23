# social-images

Generate on-brand hero images for social posts (IG / FB / TikTok cover). The
Social Media Manager bot calls this when it needs a visual and the Google
Drive content bank doesn't have a match.

## Why Flux 1.1 Pro Ultra (via Replicate)

Evaluated for photorealistic destination/travel imagery in Dec 2026:

- **Flux 1.1 Pro Ultra (chosen)** — strongest photorealism without the glossy
  "AI render" look, handles tropical light, sand, water, and foliage without
  going cartoonish. Up to ~4MP output. Stable `replicate.delivery` URLs that
  Publer can ingest directly.
- Ideogram v3 — best at in-image text, which we don't need (caption lives in
  Publer). Weaker on natural lighting.
- Imagen 4 — comparable quality but access via Google Cloud is heavier to set
  up for a single-script pipeline.
- Flux schnell/dev — faster/cheaper but visibly lower fidelity on water,
  skin, and foliage.

If quality drifts, the single swap is the `MODEL` constant in `generate.mjs`.

## Install

Nothing to install — uses `fetch` from Node 18+.

Add to `.env.local` at the repo root:

```
REPLICATE_API_TOKEN=r8_...
```

Get a token at https://replicate.com/account/api-tokens. The Flux 1.1 Pro
Ultra model is pay-per-image (~$0.06 each at time of writing).

## Example

```sh
node scripts/social-images/generate.mjs \
  --caption "Overwater sunset bar on Aruba's calm west coast" \
  --destination aruba \
  --aspect square
```

Prints JSON:

```json
{
  "url": "https://replicate.delivery/.../out.jpg",
  "aspect": "square",
  "aspect_ratio": "1:1",
  "destination": "aruba",
  "model": "black-forest-labs/flux-1.1-pro-ultra",
  "prompt": "..."
}
```

Flags:

- `--caption` (required) — the post hook; feeds the "mood" line of the prompt.
- `--destination` (required) — one of `aruba`, `cancun`, `cabo`, `punta-cana`,
  `jamaica`, `turks-caicos`, `bahamas`, `riviera-maya`, `general`.
- `--aspect` — `square` (1:1, IG feed, default), `portrait` (4:5, IG feed
  portrait), `landscape` (16:9, FB / wide).

## How the bot calls it

From the Social Media Manager bot, shell out and parse `stdout`:

```sh
node scripts/social-images/generate.mjs --caption "…" --destination aruba --aspect square
```

Then pass `url` to the Publer media upload (`upload_publer_media_from_url`).
Do that in the bot, not here — this script is pure generation.

## URL lifetime

`replicate.delivery` URLs are stable for ~24 hours. For same-day publishing
that's enough. If the bot queues images for later, re-upload the `url` to
Vercel Blob (already on our stack) and store the Blob URL instead. Out of
scope for this script.

## Not in scope

- No Publer calls.
- No Sanity writes.
- No cropping/overlay — Flux returns the exact aspect ratio requested.
- No text-on-image — captions live in the Publer post body.
