import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The workspace keeps a single .env at the root (see README). Load it so
// `pnpm test` works from any directory; in CI the variables are already set.
const rootEnv = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../.env",
);
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);
process.env.SESSION_SECRET ??=
  "integration-test-session-secret-0123456789abcdef";
