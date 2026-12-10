import { buildApp } from "./app.js";
import { ensureStoreBasics } from "./lib/bootstrap.js";

const app = await buildApp();
const port = Number(process.env.PORT ?? 4000);

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "shutting_down");
  await app.close();
  process.exit(0);
};
process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));

await ensureStoreBasics(app.log);
// HOST="::" listens on IPv6 and IPv4 together. On Windows, "localhost" is tried over IPv6 first, and an
// IPv4-only server made every request wait ~200 ms for the fallback. Docker keeps the IPv4 default.
await app.listen({ port, host: process.env.HOST ?? "0.0.0.0" });
