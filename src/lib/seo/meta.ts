import { PRICE_TIER_LABELS } from '@/lib/resorts/meta';

/**
 * Search snippet length limits. Google cuts titles around 60 to 65 characters
 * and descriptions around 155 to 165, so metadata is built to fit.
 */
export const TITLE_MAX = 65;
export const DESCRIPTION_MAX = 165;

const BRAND_SUFFIX = ' | VacationPro';
const DASHES = /\s*[–—]\s*/g;

/**
 * Trim text to at most `max` characters, cutting on a word boundary and
 * dropping trailing punctuation so the result never ends mid-word.
 */
export function clampText(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max + 1);
  const lastSpace = cut.lastIndexOf(' ');
  const base = lastSpace > 0 ? cut.slice(0, lastSpace) : clean.slice(0, max);
  return base.replace(/[\s,;:.\-(]+$/, '');
}

/** First candidate that fits `max`, else the last candidate clamped. */
export function firstThatFits(candidates: string[], max: number): string {
  for (const c of candidates) {
    if (c.length <= max) return c;
  }
  return clampText(candidates[candidates.length - 1] ?? '', max);
}

function withoutDashes(text: string): string {
  return text.replace(DASHES, ', ').replace(/\s+,/g, ',').replace(/\s+/g, ' ').trim();
}

/** Resort page title: the longest high-intent review variant that fits TITLE_MAX. */
export function resortTitle(name: string): string {
  const variants = [
    `${name} Review (2026): Honest Pros, Cons & Who Should Skip It${BRAND_SUFFIX}`,
    `${name} Review (2026): Pros, Cons & Who Should Skip It${BRAND_SUFFIX}`,
    `${name} Review (2026): Who Should Skip It${BRAND_SUFFIX}`,
    `${name} Review (2026)${BRAND_SUFFIX}`,
    `${name} Review${BRAND_SUFFIX}`,
    `${name}${BRAND_SUFFIX}`,
  ];
  const fit = variants.find((v) => v.length <= TITLE_MAX);
  if (fit) return fit;
  return `${clampText(name, TITLE_MAX - BRAND_SUFFIX.length)}${BRAND_SUFFIX}`;
}

export interface ResortDescriptionInput {
  name: string;
  destination: string;
  ageLabel: string;
  adultsOnly: boolean | null;
  couplesOnly: boolean;
  priceTier: 1 | 2 | 3 | null;
  summary: string;
}

function audiencePhrase(input: ResortDescriptionInput): string {
  if (input.couplesOnly) return 'couples only';
  if (input.adultsOnly === true) return input.ageLabel.toLowerCase();
  if (input.adultsOnly === false) return 'family-friendly';
  return input.ageLabel.toLowerCase();
}

function firstSentence(text: string): string {
  const clean = withoutDashes(text);
  const match = clean.match(/^(.+?[.!?])(?:\s|$)/);
  return (match?.[1] ?? clean).replace(/[.!?]$/, '');
}

/** Resort page description from verified record fields, capped at DESCRIPTION_MAX. */
export function resortDescription(input: ResortDescriptionInput): string {
  const audience = audiencePhrase(input);
  const price = input.priceTier ? PRICE_TIER_LABELS[input.priceTier].toLowerCase() : null;
  const facts = [audience, price].filter(Boolean).join(', ');
  const lead = withoutDashes(`${input.name} review in ${input.destination}: ${facts}.`);
  const snippet = firstSentence(input.summary);
  const candidates = [
    snippet ? `${lead} ${snippet}. Pros, cons, and who should skip it.` : '',
    snippet ? `${lead} ${snippet}.` : '',
    `${lead} Pros, cons, and who should skip it.`,
    lead,
  ].filter(Boolean);
  return firstThatFits(candidates, DESCRIPTION_MAX);
}
