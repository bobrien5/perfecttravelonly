import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { AUTH_DIR, STORAGE_STATE_PATH, loadConfig } from "../lib/config.js";

async function main() {
  const env = loadConfig();
  mkdirSync(AUTH_DIR, { recursive: true });

  console.log(`Opening ${env.FORA_PORTAL_URL} — sign in (including 2FA).`);
  console.log("When you see the authenticated dashboard, return to this terminal and press Enter.");

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto(env.FORA_PORTAL_URL, { waitUntil: "domcontentloaded" });

  await new Promise<void>((resolveWait) => {
    process.stdin.resume();
    process.stdin.once("data", () => resolveWait());
  });

  await context.storageState({ path: STORAGE_STATE_PATH });
  console.log(`Saved storage state to ${STORAGE_STATE_PATH}`);

  await browser.close();
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
