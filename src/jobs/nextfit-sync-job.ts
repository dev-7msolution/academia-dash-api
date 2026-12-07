import { syncAllConnectedBoxes } from "../modules/integrations/nextfit-sync.service.js";

const FIVE_MINUTES_MS = 5 * 60 * 1000;

/** Roda a sincronização imediatamente e depois a cada 5 minutos. */
export function startNextfitSyncJob(onError: (error: unknown) => void): NodeJS.Timeout {
  const run = () => {
    syncAllConnectedBoxes().catch(onError);
  };

  run();
  return setInterval(run, FIVE_MINUTES_MS);
}
