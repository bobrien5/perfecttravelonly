import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const ENV_FILE = fileURLToPath(new URL('../../.env.local', import.meta.url));

/**
 * Return SANITY_API_WRITE_TOKEN, loading .env.local first if it exists.
 * Variables already set in the shell win. Exits with a readable error if missing.
 */
export function requireSanityWriteToken() {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

  const token = process.env.SANITY_API_WRITE_TOKEN?.trim();
  if (!token) {
    console.error(
      'Missing SANITY_API_WRITE_TOKEN. Create a token with write access at ' +
        'https://www.sanity.io/manage and set SANITY_API_WRITE_TOKEN in .env.local.'
    );
    process.exit(1);
  }
  return token;
}
