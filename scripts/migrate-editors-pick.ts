/**
 * Copy editorialNotes to editorsPick on exactly these four Punta Cana deals:
 *
 *   barcelo-bavaro-beach-3-nights
 *   hard-rock-punta-cana-3-nights
 *   riu-palace-macao-3-nights
 *   riu-palace-punta-cana-3-nights
 *
 *   npx tsx scripts/migrate-editors-pick.ts --dry-run   # checks only, writes nothing
 *   npx tsx scripts/migrate-editors-pick.ts             # writes drafts
 *
 * Writes drafts only and never publishes. editorialNotes is not changed. Safe
 * to re-run: deals that already have editorsPick are skipped.
 * Reads .env.local, or the file named by VACATIONPRO_ENV_FILE.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Mutation } from '@sanity/client';
import { editorsPickMutations, PUNTA_CANA_DEALS, type DealDoc } from '../src/sanity/lib/migrate-editors-pick';

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const unknown = args.filter((a) => a !== '--dry-run');
  if (unknown.length) throw new Error(`Unknown argument: ${unknown.join(' ')}`);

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

  const ids = PUNTA_CANA_DEALS.flatMap(({ id }) => [id, `drafts.${id}`]);
  const docs = await client.fetch<DealDoc[]>('*[_id in $ids]', { ids });
  const byId = new Map(docs.map((d) => [d._id, d]));

  const mutations = PUNTA_CANA_DEALS.flatMap((target) => {
    const planned = editorsPickMutations(target, byId.get(target.id), byId.get(`drafts.${target.id}`));
    const action = planned.length ? (dryRun ? 'would write draft' : 'writing draft') : 'skipped, already has editorsPick';
    console.log(`${target.slug}: ${action}`);
    return planned;
  });

  if (mutations.length) await client.mutate(mutations as Mutation[], { dryRun });
  console.log(dryRun ? 'Dry run: nothing was written.' : `Done: ${mutations.length} drafts written, nothing published.`);
}

main().catch((e) => {
  console.error(`ERROR: migrate-editors-pick: ${e.message}`);
  process.exitCode = 1;
});
