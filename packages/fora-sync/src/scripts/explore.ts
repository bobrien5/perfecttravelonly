import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Request } from "playwright";
import { PACKAGE_ROOT, STORAGE_STATE_PATH, assertStorageState, loadConfig } from "../lib/config.js";

type XhrHit = {
  method: string;
  url: string;
  resourceType: string;
  fromPage: string;
};

async function main() {
  const env = loadConfig();
  assertStorageState();

  const outDir = resolve(PACKAGE_ROOT, ".explore");
  mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({ storageState: STORAGE_STATE_PATH });
  const page = await context.newPage();

  const hits: XhrHit[] = [];
  page.on("request", (req: Request) => {
    const rt = req.resourceType();
    if (rt !== "xhr" && rt !== "fetch") return;
    hits.push({
      method: req.method(),
      url: req.url(),
      resourceType: rt,
      fromPage: page.url(),
    });
  });

  console.log(`Opening ${env.FORA_PORTAL_URL}. Navigate through bookings, commissions, clients.`);
  console.log("When done, return here and press Enter to save a surface-map draft.");
  await page.goto(env.FORA_PORTAL_URL, { waitUntil: "domcontentloaded" });

  await new Promise<void>((resolveWait) => {
    process.stdin.resume();
    process.stdin.once("data", () => resolveWait());
  });

  const byHost = new Map<string, XhrHit[]>();
  for (const h of hits) {
    const host = new URL(h.url).host;
    const list = byHost.get(host) ?? [];
    list.push(h);
    byHost.set(host, list);
  }

  const summary = {
    capturedAt: new Date().toISOString(),
    totalXhr: hits.length,
    byHost: Object.fromEntries(
      Array.from(byHost.entries()).map(([host, list]) => [
        host,
        Array.from(new Set(list.map((h) => `${h.method} ${new URL(h.url).pathname}`))).sort(),
      ]),
    ),
  };

  const outPath = resolve(outDir, `xhr-${Date.now()}.json`);
  writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(`Wrote ${outPath}`);
  console.log(`Captured ${hits.length} XHR/fetch calls across ${byHost.size} hosts.`);
  console.log("Use this to fill in docs/fora-portal-map.md.");

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
