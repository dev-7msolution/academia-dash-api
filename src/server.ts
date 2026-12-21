import { buildApp } from "./app.js";
import { env } from "./env.js";
import { startNextfitSyncJob } from "./jobs/nextfit-sync-job.js";
import { startNextfitFutureSyncJob } from "./jobs/nextfit-future-sync-job.js";

async function main() {
  const app = await buildApp();

  await app.listen({ port: env.PORT, host: "0.0.0.0" });

  startNextfitSyncJob((error) => app.log.error(error));
  startNextfitFutureSyncJob((error) => app.log.error(error));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
