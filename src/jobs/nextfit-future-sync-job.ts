import { syncAllConnectedBoxesFutureClasses } from "../modules/integrations/nextfit-sync.service.js";

const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Pré-cria o calendário dos próximos dias (sem check-ins), separado do job
 * de check-ins de 5 min pra não sobrecarregar aquele com uma janela maior.
 * Roda imediatamente e depois a cada hora — não precisa de mais frequência
 * já que é só pra antecipar aulas que o NextFit ainda não tinha mostrado.
 */
export function startNextfitFutureSyncJob(onError: (error: unknown) => void): NodeJS.Timeout {
  const run = () => {
    syncAllConnectedBoxesFutureClasses().catch(onError);
  };

  run();
  return setInterval(run, ONE_HOUR_MS);
}
