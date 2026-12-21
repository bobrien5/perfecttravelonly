import { chromium } from "playwright";
import { STORAGE_STATE_PATH, assertStorageState, loadConfig } from "../lib/config.js";

async function main() {
  const env = loadConfig();
  assertStorageState();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ storageState: STORAGE_STATE_PATH });
  const page = await context.newPage();

  const response = await page.goto(env.FORA_PORTAL_URL, { waitUntil: "domcontentloaded" });
  const status = response?.status() ?? 0;

  if (status >= 400) {
    console.error(`Portal returned HTTP ${status}. Session may be expired — run \`npm run fora:login\`.`);
    await browser.close();
    process.exit(2);
  }

  const url = page.url();
  if (/\/(login|signin|auth)/i.test(url)) {
    console.error(`Redirected to ${url} — session expired. Run \`npm run fora:login\`.`);
    await browser.close();
    process.exit(2);
  }

  const title = await page.title();
  const bodyText = (await page.locator("body").innerText().catch(() => "")).slice(0, 4000);

  const emailMatch = bodyText.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/);
  const nameHint = await page
    .locator('[data-testid*="user" i], [aria-label*="account" i], [class*="avatar" i]')
    .first()
    .innerText()
    .catch(() => "");

  console.log(JSON.stringify({
    url,
    title,
    emailFound: emailMatch?.[0] ?? null,
    accountHint: nameHint || null,
  }, null, 2));

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
