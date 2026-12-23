import { config as loadEnv } from "dotenv";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(here, "..", "..");

loadEnv({ path: resolve(packageRoot, ".env") });

export const PACKAGE_ROOT = packageRoot;
export const AUTH_DIR = resolve(packageRoot, ".auth");
export const STORAGE_STATE_PATH = resolve(AUTH_DIR, "fora.json");

const EnvSchema = z.object({
  FORA_PORTAL_URL: z.string().url().default("https://advisor.fora.travel"),
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
});

export type Env = z.infer<typeof EnvSchema>;

export function loadConfig(): Env {
  const parsed = EnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error("Invalid environment:", parsed.error.flatten().fieldErrors);
    process.exit(1);
  }
  return parsed.data;
}

export function assertStorageState(): void {
  if (!existsSync(STORAGE_STATE_PATH)) {
    console.error(
      `No storage state found at ${STORAGE_STATE_PATH}. Run \`npm run fora:login\` first.`,
    );
    process.exit(1);
  }
}
