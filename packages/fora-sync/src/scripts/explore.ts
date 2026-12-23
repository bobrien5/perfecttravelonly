import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Request, type Response } from "playwright";
import { PACKAGE_ROOT, STORAGE_STATE_PATH, assertStorageState, loadConfig } from "../lib/config.js";

type XhrHit = {
  method: string;
  url: string;
  resourceType: string;
  fromPage: string;
};

type Payload = {
  method: string;
  url: string;
  status: number;
  requestBody: unknown;
  responseBody: unknown;
  capturedAt: string;
  truncated?: boolean;
};

const MAX_PAYLOADS = 500;
const MAX_BODY_BYTES = 500 * 1024;
const API_HOST = "api.fora.travel";

function redact<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map((v) => redact(v)) as unknown as T;
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      const lower = k.toLowerCase();
      if (lower === "authorization" || lower === "cookie" || lower === "set-cookie" || lower.includes("token")) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = redact(v);
      }
    }
    return out as unknown as T;
  }
  return value;
}

function tryParseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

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

  const payloads = new Map<string, Payload>();
  context.on("response", (response: Response) => {
    void (async () => {
      try {
        const url = response.url();
        let host: string;
        try {
          host = new URL(url).host;
        } catch {
          return;
        }
        if (host !== API_HOST) return;
        const status = response.status();
        if (status >= 300) return;
        const headers = response.headers();
        const contentType = headers["content-type"] ?? headers["Content-Type"] ?? "";
        if (!contentType.toLowerCase().includes("application/json")) return;

        const request = response.request();
        const method = request.method();
        const key = `${method} ${url}`;

        if (!payloads.has(key) && payloads.size >= MAX_PAYLOADS) return;

        let bodyText: string;
        try {
          bodyText = await response.text();
        } catch {
          return;
        }

        let truncated = false;
        let responseBody: unknown;
        if (Buffer.byteLength(bodyText, "utf8") > MAX_BODY_BYTES) {
          truncated = true;
          responseBody = {
            truncated: true,
            preview: bodyText.slice(0, 2000),
          };
        } else {
          responseBody = tryParseJson(bodyText);
        }

        let requestBody: unknown;
        const postData = request.postData();
        if (postData) {
          requestBody = tryParseJson(postData);
        }

        const payload: Payload = {
          method,
          url,
          status,
          requestBody: redact(requestBody),
          responseBody: redact(responseBody),
          capturedAt: new Date().toISOString(),
        };
        if (truncated) payload.truncated = true;
        payloads.set(key, payload);
      } catch {
        // Ignore capture errors so they never break exploration.
      }
    })();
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

  const ts = Date.now();
  const outPath = resolve(outDir, `xhr-${ts}.json`);
  writeFileSync(outPath, JSON.stringify(summary, null, 2));
  console.log(`Wrote ${outPath}`);

  const payloadsPath = resolve(outDir, `payloads-${ts}.json`);
  const payloadsOut = {
    capturedAt: new Date().toISOString(),
    host: API_HOST,
    totalPayloads: payloads.size,
    maxPayloads: MAX_PAYLOADS,
    maxBodyBytes: MAX_BODY_BYTES,
    payloads: Object.fromEntries(payloads),
  };
  writeFileSync(payloadsPath, JSON.stringify(payloadsOut, null, 2));
  console.log(`Wrote ${payloadsPath}`);
  console.log(`Captured ${hits.length} XHR/fetch calls across ${byHost.size} hosts.`);
  console.log(`Captured ${payloads.size} ${API_HOST} JSON payloads.`);
  console.log("Use this to fill in docs/fora-portal-map.md.");

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
