---
name: image-generation
description: Use when generating any images for VacationPro — carousels, blog hero images, deal cards, resort photos, Facebook/Reels thumbnails. Covers batched Gemini API scripts (preferred for 3+ images), existing Marketing/scripts renderers, nano-banana MCP for one-offs, and photo_cards spec-driven cards.
---

# Image generation for VacationPro

Two pipelines exist. Pick based on count and purpose.

## Rule: batch via Gemini API, not MCP loops

For **3+ images**, write a Python script that calls the Gemini API directly using `GEMINI_API_KEY` from env. Do **not** loop `nano-banana` MCP calls.

**Why:** each MCP `generate_image` returns the full preview into context (~1K+ tokens/image), runs sequentially at 15–30s each, and bloats both context and wall time. Direct API is faster, cheaper, and uses the same `gemini-2.5-flash-image` model.

**Pattern:**
- Read `GEMINI_API_KEY` from env (ask if missing).
- `POST https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent`
- Loop prompts, save PNGs to disk, log progress to stdout.
- After batch, spot-check 3–4 random outputs visually before declaring done.

## Picking a provider

Three API surfaces are available. Pick based on the model needed.

| Surface | Use for | Key | Script reference |
|---|---|---|---|
| Gemini direct (Python) | Default for batches on `gemini-2.5-flash-image` | `GEMINI_API_KEY` | `Marketing/scripts/gen-blog-hero-images.py` |
| nano-banana MCP | One-off Gemini images, `continue_editing` iteration, image→video, speech | `GEMINI_API_KEY` (or `configure_gemini_token`) | — |
| KIE.ai (MCP or Python) | Non-Gemini models: Nano Banana Pro, Seedream 4.5, Flux 2, Imagen 4, Ideogram V3; also GPT-image-2 | `KIE_AI_KEY` from env **or** `Marketing/.keys` | `Marketing/scripts/kie_gpt_image.py` |

Nano-banana MCP tools: `generate_image`, `edit_image`, `continue_editing`, `image_to_video`, `generate_video`, `generate_speech`.

KIE.ai MCP tools cover all its hosted models through one server; preview + confirm the exact request before generating when the model is expensive.

## Existing repo tooling (prefer over writing new scripts)

**Hero images / blog:**
- `Marketing/scripts/gen-blog-hero-images.py` — batched Gemini for blog hero images
- `Marketing/scripts/_render_blog_carousels.py` — blog → carousel renderer

**Deal / resort / carousel:**
- `Marketing/scripts/render-resort-carousels.mjs` — resort-grouped carousels
- `Marketing/scripts/render-match-carousel.mjs` — resort-match carousels
- `Marketing/scripts/render-cancun-carousel5.mjs`, `gen-cancun-carousel-images.mjs` — one-off Cancun set (templates for new destinations)
- `Marketing/scripts/post_carousel_publer.py` — pushes rendered carousels to Publer

**Photo cards (spec-driven):**
- `Marketing/scripts/photo_cards/` — module with `run.py` orchestrator, `render.py`, `planner.py`, `posts.py`, `review.py`, `zones.py`, and specs in `photo_cards/specs/`
- Read `Marketing/scripts/photo_cards/SPEC_INSTR.md` before adding or editing a card spec
- `ledger.json` tracks what has been rendered — consult before re-running

**Facebook / competitor imagery:**
- `Marketing/scripts/fb_image_from_competitor.py` — derive FB images from competitor refs
- `Marketing/scripts/kie_gpt_image.py` — KIE.ai `gpt-image-2-text-to-image` via `/api/v1/jobs/createTask`; reads `KIE_AI_KEY` from env or `Marketing/.keys`

## How to apply

1. Count images needed. 1–2 → MCP or single API call. 3+ → batched Python script.
2. Check `Marketing/scripts/` for an existing renderer that matches the surface (blog hero, resort carousel, photo card, FB image). Reuse before writing new.
3. For photo cards specifically, read `Marketing/scripts/photo_cards/SPEC_INSTR.md` and follow its spec format.
4. Load keys from env (never hardcode): `GEMINI_API_KEY` for Gemini / nano-banana, `KIE_AI_KEY` for KIE.ai (falls back to `Marketing/.keys`).
5. Save outputs under `Marketing/` in the folder matching the surface; log counts.
6. Spot-check outputs before claiming done.

## Related

Publer scheduling: `Marketing/scripts/post_carousel_publer.py` and the Publer MCP tool mounted on this bot.
