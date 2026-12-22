import { chromium } from "playwright";
import { STORAGE_STATE_PATH, assertStorageState, loadConfig } from "../lib/config.js";

type SessionResp = {
  user?: {
    id?: string;
    email?: string;
    name?: string;
    emailVerified?: boolean;
  };
  session?: {
    userId?: string;
    expiresAt?: string;
    djangoCredentialKind?: string;
  };
};

type ProfileResp = {
  id?: number;
  uuid?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  personal_email?: string;
};

async function main() {
  const env = loadConfig();
  assertStorageState();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ storageState: STORAGE_STATE_PATH });
  const page = await context.newPage();

  // Capture profile payload directly from the network — the app itself fires
  // GET /v1/profile/ on load with the correct Authorization header, so we
  // just wait for that response rather than reconstructing the auth flow.
  const profileResponsePromise = page
    .waitForResponse(
      (r) => /\/v1\/profile\/?($|\?)/.test(r.url()) && r.status() === 200,
      { timeout: 20000 },
    )
    .catch(() => null);

  const navResp = await page
    .goto(env.FORA_PORTAL_URL, { waitUntil: "domcontentloaded", timeout: 30000 })
    .catch(() => null);

  const status = navResp?.status() ?? 0;
  if (status >= 400 || /\/(login|signin|auth)/i.test(page.url())) {
    console.error(
      `Portal did not load as an authenticated session (status=${status}, url=${page.url()}). ` +
        `Run \`npm run fora:login\`.`,
    );
    await browser.close();
    process.exit(2);
  }

  const portalBase = new URL(env.FORA_PORTAL_URL).origin;
  const sessionUrl = `${portalBase}/api/auth/get-session`;
  const profileUrl = `https://api.fora.travel/v1/profile/`;

  let session: SessionResp | null = null;
  let profile: ProfileResp | null = null;
  const errors: string[] = [];

  // /api/auth/get-session is served by the portal itself, so cookies from
  // storageState are sufficient — use the Playwright request context.
  try {
    const r = await context.request.get(sessionUrl, { timeout: 15000 });
    if (r.ok()) {
      session = (await r.json()) as SessionResp;
    } else {
      errors.push(`get-session HTTP ${r.status()}`);
    }
  } catch (e) {
    errors.push(`get-session error: ${(e as Error).message}`);
  }

  // Prefer the response the app itself fetched (correct Authorization header).
  try {
    const profileResp = await profileResponsePromise;
    if (profileResp) {
      profile = (await profileResp.json()) as ProfileResp;
    } else {
      errors.push(`profile: no ${profileUrl} response observed within timeout`);
    }
  } catch (e) {
    errors.push(`profile parse error: ${(e as Error).message}`);
  }

  await browser.close();

  if (!session?.user?.email && !profile?.email) {
    console.error("Could not resolve advisor identity from any signal.");
    for (const e of errors) console.error("  -", e);
    process.exit(2);
  }

  const name =
    [profile?.first_name, profile?.last_name].filter(Boolean).join(" ").trim() ||
    session?.user?.name ||
    null;

  const result = {
    source: profile?.email
      ? "api.fora.travel/v1/profile/"
      : "advisor.fora.travel/api/auth/get-session",
    name,
    email: profile?.email ?? session?.user?.email ?? null,
    personalEmail: profile?.personal_email ?? null,
    advisorId: profile?.id ?? null,
    userUuid: profile?.uuid ?? session?.user?.id?.replace(/^user:/, "") ?? null,
    credentialKind: session?.session?.djangoCredentialKind ?? null,
    sessionExpiresAt: session?.session?.expiresAt ?? null,
    warnings: errors.length ? errors : undefined,
  };

  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
