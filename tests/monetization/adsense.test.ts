import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import nextConfig from '../../next.config';
import { ADSENSE_CLIENT } from '../../src/components/monetization/AdScripts';

describe('AdSense', () => {
  it('authorizes the publisher ID the ad script uses', () => {
    const adsTxt = readFileSync('public/ads.txt', 'utf8');
    const pub = ADSENSE_CLIENT.replace(/^ca-/, '');
    expect(adsTxt).toContain(`google.com, ${pub}, DIRECT, f08c47fec0942fa0`);
  });

  it('does not redirect /ads.txt, which would shadow the static file', async () => {
    const rules = await nextConfig.redirects!();
    expect(rules.some((r) => r.source === '/ads.txt')).toBe(false);
  });
});
