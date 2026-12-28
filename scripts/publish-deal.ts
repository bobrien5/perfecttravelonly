/**
 * Publish deal drafts. This is the only supported way to publish a deal from a
 * script: it always clears editorialNotes, which members can see once live.
 * Do not publish deals with raw Sanity mutations.
 *
 *   npx tsx scripts/publish-deal.ts --dry-run <slug> [<slug> ...]   # checks only, writes nothing
 *   npx tsx scripts/publish-deal.ts <slug> [<slug> ...]             # publishes
 *
 * All the deals named are published in one transaction, or none are.
 * Reads .env.local, or the file named by VACATIONPRO_ENV_FILE.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Mutation } from '@sanity/client';
import { publishDealMutations, STRIP_ON_PUBLISH, type DealDraft } from '../src/sanity/lib/publish-deal';

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const slugs = [...new Set(args.filter((a) => a !== '--dry-run'))];
  const unknown = slugs.filter((s) => s.startsWith('-'));
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(' ')}`);
  if (!slugs.length) throw new Error('Usage: npx tsx scripts/publish-deal.ts [--dry-run] <slug> [<slug> ...]');

  const envFile = process.env.VACATIONPRO_ENV_FILE || path.resolve(__dirname, '../.env.local');
  if (fs.existsSync(envFile)) process.loadEnvFile(envFile);
  const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
  const token = process.env.SANITY_API_WRITE_TOKEN;
  if (!projectId || !token) {
    throw new Error(`NEXT_PUBLIC_SANITY_PROJECT_ID and SANITY_API_WRITE_TOKEN must be set (looked in ${envFile})`);
  }
  const client = createClient({
    projectId,
    token,
    dataset: process.env.NEXT_PUBLIC_SANITY_DATASET || 'production',
    apiVersion: process.env.NEXT_PUBLIC_SANITY_API_VERSION || '2026-03-09',
    useCdn: false,
    perspective: 'raw',
  });

  const drafts = await client.fetch<DealDraft[]>(
    '*[_type == "deal" && _id in path("drafts.**") && slug.current in $slugs]',
    { slugs },
  );
  for (const slug of slugs) {
    const n = drafts.filter((d) => (d.slug as { current: string }).current === slug).length;
    if (n !== 1) throw new Error(`Expected one draft with slug "${slug}", found ${n}`);
  }

  const mutations = drafts.flatMap(publishDealMutations) as Mutation[];
  const result = await client.mutate(mutations, { dryRun, returnDocuments: true, returnFirst: false });
  const ids = new Set(drafts.map((d) => d._id.slice('drafts.'.length)));
  const published = result.filter((d) => ids.has(d._id));
  if (published.length !== ids.size) throw new Error(`Sanity returned ${published.length} of ${ids.size} published deals`);
  for (const doc of published) {
    const left = STRIP_ON_PUBLISH.filter((f) => (doc as Record<string, unknown>)[f] !== undefined);
    if (left.length) throw new Error(`${doc._id} still has ${left.join(', ')}`);
    console.log(`${dryRun ? 'Would publish' : 'Published'} ${doc._id} (${STRIP_ON_PUBLISH.join(', ')} cleared)`);
  }
  if (dryRun) console.log('Dry run: nothing was written.');
}

main().catch((e) => {
  console.error(`ERROR: publish-deal: ${e.message}`);
  process.exitCode = 1;
});
