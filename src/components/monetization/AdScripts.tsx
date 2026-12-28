'use client';

import { usePathname } from 'next/navigation';

/** Must match the publisher ID in public/ads.txt, or Google will not serve ads. */
export const ADSENSE_CLIENT = 'ca-pub-4007298235908015';

/**
 * Google AdSense loader. Placements come from Auto ads, configured in the
 * AdSense dashboard, so there are no ad slots in the code.
 *
 * It loads on content routes only. Conversion pages are deliberately skipped:
 * a display ad on the $99 concierge checkout flow costs far more in lost
 * bookings than it earns in RPM. Add any future checkout or quote route to
 * AD_FREE_PREFIXES, and to the page exclusions in AdSense: once loaded, the
 * script survives client-side navigation from a content page to an ad-free one.
 */
export const AD_FREE_PREFIXES = ['/concierge-planning', '/quote', '/links', '/studio', '/admin', '/quiz', '/resorts', '/compare'];

export function isAdFreePath(pathname: string | null): boolean {
  if (!pathname) return false;
  return AD_FREE_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export default function AdScripts() {
  const pathname = usePathname();
  if (isAdFreePath(pathname)) return null;

  // A plain async script rather than next/script: React puts it in the served
  // <head>, where Google's crawler can see it, and AdSense rejects the
  // data-nscript attribute next/script adds.
  return (
    <script
      async
      src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`}
      crossOrigin="anonymous"
    />
  );
}
