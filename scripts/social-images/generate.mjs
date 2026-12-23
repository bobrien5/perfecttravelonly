#!/usr/bin/env node
// Generate a social hero image for a caption + destination.
//
// Uses Flux 1.1 Pro Ultra via Replicate — best photorealistic travel output
// with minimal AI tells at time of writing (Dec 2026). Returns a public
// https URL on replicate.delivery that Publer can ingest directly.
//
// Env: REPLICATE_API_TOKEN (set in .env.local or process env).
//
// Usage:
//   node scripts/social-images/generate.mjs \
//     --caption "Overwater bungalows in Aruba's calm west coast" \
//     --destination aruba \
//     --aspect square
//
//   --aspect square | portrait | landscape   (default: square = 1:1 for IG feed)
//
// Output: prints JSON { url, aspect, prompt, model } to stdout.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..', '..');

function loadEnvLocal() {
  const p = path.join(ROOT, '.env.local');
  const out = {};
  if (!fs.existsSync(p)) return out;
  for (const line of fs.readFileSync(p, 'utf8').split('\n')) {
    const t = line.trim();
    if (!t || t.startsWith('#') || !t.includes('=')) continue;
    const i = t.indexOf('=');
    out[t.slice(0, i).trim()] = t
      .slice(i + 1)
      .trim()
      .replace(/^['"]|['"]$/g, '');
  }
  return out;
}
const ENV = { ...loadEnvLocal(), ...process.env };
const TOKEN = ENV.REPLICATE_API_TOKEN;
if (!TOKEN) {
  console.error('ERROR: REPLICATE_API_TOKEN not set. Add it to .env.local.');
  process.exit(1);
}

const ARGS = process.argv.slice(2);
function flag(name, def) {
  const i = ARGS.indexOf(`--${name}`);
  return i >= 0 && i + 1 < ARGS.length ? ARGS[i + 1] : def;
}
const CAPTION = flag('caption');
const DESTINATION = (flag('destination') || '').toLowerCase();
const ASPECT = flag('aspect', 'square');

if (!CAPTION || !DESTINATION) {
  console.error('ERROR: --caption and --destination are required.');
  console.error('Destinations: aruba, cancun, cabo, punta-cana, jamaica, turks-caicos, bahamas, riviera-maya, general');
  process.exit(1);
}

const DESTINATION_PROMPTS = {
  aruba:
    'Aruba: turquoise Caribbean water, white sand, divi-divi trees, palm fronds, pastel sunset sky over the west coast',
  cancun:
    'Cancun: bright turquoise Caribbean sea, powder-white sand beach, swaying palm trees, Mexican Riviera coastline',
  cabo:
    'Los Cabos: dramatic Pacific-meets-Sea-of-Cortez coastline, golden desert cliffs, rocky arch formations, deep blue water',
  'punta-cana':
    'Punta Cana: long palm-lined Caribbean beach, soft white sand, clear shallow turquoise water, lush tropical vegetation',
  jamaica:
    'Jamaica: lush green mountains meeting a turquoise Caribbean bay, waterfall edges, tropical foliage, warm golden light',
  'turks-caicos':
    'Turks and Caicos: impossibly clear aquamarine water, pristine white sand bar, Grace Bay style flat shallows, bright sky',
  bahamas:
    'Bahamas: pastel-colonial beach town, clear teal water, pink sand hints, calm shoreline, bright tropical sun',
  'riviera-maya':
    'Riviera Maya: Mayan jungle meeting Caribbean sea, cenote blues, palm canopy, soft white sand, warm humid light',
  general:
    'luxury Caribbean / Mexican resort beach: turquoise water, palm trees, soft white sand, warm golden-hour light',
};

const base = DESTINATION_PROMPTS[DESTINATION];
if (!base) {
  console.error(`ERROR: unknown destination "${DESTINATION}". Valid: ${Object.keys(DESTINATION_PROMPTS).join(', ')}`);
  process.exit(1);
}

const ASPECT_MAP = {
  square: '1:1', // 1080x1080 IG feed
  portrait: '4:5', // 1080x1350 IG feed portrait
  landscape: '16:9', // 1920x1080 FB / wide
};
const aspect_ratio = ASPECT_MAP[ASPECT];
if (!aspect_ratio) {
  console.error(`ERROR: unknown aspect "${ASPECT}". Valid: square, portrait, landscape`);
  process.exit(1);
}

// Prompt: destination base + caption-derived hook. We ask explicitly for
// editorial travel-magazine photography to avoid the glossy-AI-render look.
const PROMPT = [
  'Editorial travel photography, shot on a full-frame camera, natural light, shallow depth of field, photorealistic, no text, no logos, no watermarks, no people in frame unless implied by the scene.',
  `Scene: ${base}.`,
  `Mood / hook: ${CAPTION}`,
  'Color: warm, saturated but natural. Avoid HDR, avoid over-smoothing, avoid plastic skin, avoid cartoonish colors.',
].join(' ');

const MODEL = 'black-forest-labs/flux-1.1-pro-ultra';

async function run() {
  const createRes = await fetch(`https://api.replicate.com/v1/models/${MODEL}/predictions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      'Content-Type': 'application/json',
      Prefer: 'wait',
    },
    body: JSON.stringify({
      input: {
        prompt: PROMPT,
        aspect_ratio,
        output_format: 'jpg',
        safety_tolerance: 2,
        raw: false,
      },
    }),
  });

  if (!createRes.ok) {
    const txt = await createRes.text();
    console.error(`Replicate error ${createRes.status}: ${txt}`);
    process.exit(1);
  }
  let pred = await createRes.json();

  // If Prefer: wait didn't finish in time, poll.
  while (pred.status !== 'succeeded' && pred.status !== 'failed' && pred.status !== 'canceled') {
    await new Promise((r) => setTimeout(r, 1500));
    const pollRes = await fetch(pred.urls.get, {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    pred = await pollRes.json();
  }

  if (pred.status !== 'succeeded') {
    console.error(`Prediction ${pred.status}: ${pred.error || 'unknown error'}`);
    process.exit(1);
  }

  const url = Array.isArray(pred.output) ? pred.output[0] : pred.output;
  console.log(
    JSON.stringify(
      {
        url,
        aspect: ASPECT,
        aspect_ratio,
        destination: DESTINATION,
        model: MODEL,
        prompt: PROMPT,
      },
      null,
      2,
    ),
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
