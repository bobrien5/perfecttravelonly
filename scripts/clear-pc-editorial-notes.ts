/**
 * One-off follow-up to migrate-editors-pick.ts: clear editorialNotes on the
 * same four Punta Cana deals.
 *
 * Run only after the editorsPick PRs are merged and the four deals have been
 * republished. It refuses to change anything until every live deal has
 * editorsPick, so the text cannot be lost.
 *
 *   npx tsx scripts/clear-pc-editorial-notes.ts --dry-run   # checks only, writes nothing
 *   npx tsx scripts/clear-pc-editorial-notes.ts             # edits the LIVE deals and any drafts
 *
 * Reads .env.local, or the file named by VACATIONPRO_ENV_FILE.
 */
import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@sanity/client';
import { PUNTA_CANA_DEALS, type DealDoc } from '../src/sanity/lib/migrate-editors-pick';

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
  const notReady = PUNTA_CANA_DEALS.filter(({ id }) => !docs.find((d) => d._id === id)?.editorsPick?.trim());
  const draftsNotReady = docs.filter((d) => d._id.startsWith('drafts.') && !d.editorsPick?.trim());
  if (notReady.length || draftsNotReady.length) {
    const names = [...notReady.map((d) => d.id), ...draftsNotReady.map((d) => d._id)];
    throw new Error(`editorsPick is not set on ${names.join(', ')}. Nothing was changed.`);
  }

  const toClear = docs.filter((d) => d.editorialNotes !== undefined);
  for (const d of toClear) console.log(`${d._id}: ${dryRun ? 'would clear' : 'clearing'} editorialNotes`);
  if (toClear.length) {
    await client.mutate(
      toClear.map((d) => ({ patch: { id: d._id, ifRevisionID: d._rev, unset: ['editorialNotes'] } })),
      { dryRun },
    );
  }
  console.log(dryRun ? 'Dry run: nothing was written.' : `Done: cleared ${toClear.length} documents.`);
}

main().catch((e) => {
  console.error(`ERROR: clear-pc-editorial-notes: ${e.message}`);
  process.exitCode = 1;
});
