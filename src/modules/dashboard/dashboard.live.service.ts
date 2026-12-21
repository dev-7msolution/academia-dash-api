import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { classOccurrenceDashboardInclude, formatDashboardClass } from "./dashboard.service.js";
import type { LiveTimerActionInput, SetLiveSelectionInput } from "./dashboard.schema.js";

// Duração fixa da contagem regressiva de largada, antes do cronômetro do
// WOD em si começar a contar — ver LiveTimerStatus.COUNTDOWN no schema.
export const PRE_START_COUNTDOWN_SECONDS = 10;

const TIMER_STATUS_TO_API = {
  IDLE: "idle",
  COUNTDOWN: "countdown",
  RUNNING: "running",
  PAUSED: "paused",
} as const;

const BLOCK_KIND_TO_API = {
  WARMUP: "warmup",
  SKILL: "skill",
  WOD: "wod",
  CHECKINS: "checkins",
} as const;

const BLOCK_KIND_TO_DB = {
  warmup: "WARMUP",
  skill: "SKILL",
  wod: "WOD",
  checkins: "CHECKINS",
} as const;

async function ensureLiveState(boxId: string) {
  return prisma.boxLiveState.upsert({
    where: { boxId },
    update: {},
    create: { boxId },
  });
}

async function formatLiveDashboard(
  liveState: Awaited<ReturnType<typeof ensureLiveState>>,
) {
  const activeWodPart = liveState.activeWodPartId
    ? await prisma.wodPart.findUnique({ where: { id: liveState.activeWodPartId } })
    : null;

  // Conteúdo completo da aula embutido aqui (não só o id) pra quem exibe
  // (TV) não precisar cruzar com a listagem diária, que é filtrada por
  // data — a aula selecionada pode ser de qualquer dia (planejamento
  // adiantado ou WOD de um dia que já passou).
  const classOccurrence = liveState.classOccurrenceId
    ? await prisma.classOccurrence.findUnique({
        where: { id: liveState.classOccurrenceId },
        include: classOccurrenceDashboardInclude,
      })
    : null;

  return {
    classOccurrenceId: liveState.classOccurrenceId,
    classItem: classOccurrence ? formatDashboardClass(classOccurrence) : null,
    activeBlockKind: liveState.activeBlockKind ? BLOCK_KIND_TO_API[liveState.activeBlockKind] : null,
    activeWodPartId: liveState.activeWodPartId,
    timer: {
      status: TIMER_STATUS_TO_API[liveState.timerStatus],
      startedAt: liveState.timerStartedAt?.toISOString() ?? null,
      accumulatedSeconds: liveState.accumulatedSeconds,
      direction: activeWodPart?.timeCapSeconds ? ("down" as const) : ("up" as const),
      durationSeconds: activeWodPart?.timeCapSeconds ?? null,
      // Só relevante quando status é "countdown" — total da contagem
      // regressiva de largada (fixo); o cliente calcula quanto falta a
      // partir de `startedAt`, igual já faz para o cronômetro do WOD.
      countdownSeconds: PRE_START_COUNTDOWN_SECONDS,
    },
  };
}

export async function getLiveDashboard(boxId: string) {
  const liveState = await ensureLiveState(boxId);
  return formatLiveDashboard(liveState);
}

export async function setLiveSelection(boxId: string, input: SetLiveSelectionInput) {
  const classOccurrence = await prisma.classOccurrence.findUnique({
    where: { id: input.classOccurrenceId },
  });
  if (!classOccurrence || classOccurrence.boxId !== boxId) {
    throw new AppError("Aula não encontrada para este box", 404);
  }

  let activeWodPartId: string | null = null;

  if (input.blockKind === "wod") {
    if (input.wodPartId) {
      const wodPart = await prisma.wodPart.findUnique({
        where: { id: input.wodPartId },
        include: { wod: true },
      });
      if (!wodPart || wodPart.wod.classOccurrenceId !== input.classOccurrenceId) {
        throw new AppError("wodPartId não pertence ao WOD desta aula", 400);
      }
      activeWodPartId = input.wodPartId;
    }
  } else if (input.blockKind !== "checkins") {
    // "checkins" não tem nada pra validar aqui — a lista de check-ins
    // sempre "existe" (mesmo vazia) pra qualquer aula, diferente de
    // warmup/skill que precisam ter sido cadastrados antes.
    const block = await prisma.classBlock.findUnique({
      where: { classOccurrenceId_kind: { classOccurrenceId: input.classOccurrenceId, kind: BLOCK_KIND_TO_DB[input.blockKind] } },
    });
    if (!block) {
      throw new AppError(`Esta aula não tem um bloco de ${input.blockKind} cadastrado`, 400);
    }
  }

  await ensureLiveState(boxId);

  const liveState = await prisma.boxLiveState.update({
    where: { boxId },
    data: {
      classOccurrenceId: input.classOccurrenceId,
      activeBlockKind: BLOCK_KIND_TO_DB[input.blockKind],
      activeWodPartId,
      timerStatus: "IDLE",
      timerStartedAt: null,
      accumulatedSeconds: 0,
    },
  });

  return formatLiveDashboard(liveState);
}

export async function applyLiveTimerAction(boxId: string, input: LiveTimerActionInput) {
  const liveState = await ensureLiveState(boxId);

  if (!liveState.classOccurrenceId) {
    throw new AppError("Nenhuma aula selecionada para o modo live deste box", 400);
  }

  const now = new Date();
  let updated = liveState;

  if (input.action === "start") {
    if (liveState.timerStatus === "IDLE") {
      // Começa pela contagem regressiva de largada, não direto no
      // cronômetro do WOD — dá tempo da galera se posicionar.
      updated = await prisma.boxLiveState.update({
        where: { boxId },
        data: { timerStatus: "COUNTDOWN", timerStartedAt: now, accumulatedSeconds: 0 },
      });
    } else if (liveState.timerStatus === "PAUSED") {
      updated = await prisma.boxLiveState.update({
        where: { boxId },
        data: { timerStatus: "RUNNING", timerStartedAt: now },
      });
    }
    // Já em COUNTDOWN ou RUNNING: idempotente, não mexe em nada.
  } else if (input.action === "pause") {
    if (liveState.timerStatus === "RUNNING" && liveState.timerStartedAt) {
      const elapsedSeconds = Math.floor((now.getTime() - liveState.timerStartedAt.getTime()) / 1000);
      updated = await prisma.boxLiveState.update({
        where: { boxId },
        data: {
          timerStatus: "PAUSED",
          timerStartedAt: null,
          accumulatedSeconds: liveState.accumulatedSeconds + elapsedSeconds,
        },
      });
    } else if (liveState.timerStatus === "COUNTDOWN") {
      // Não dá pra "pausar" uma contagem regressiva — cancela de volta
      // pro idle, já que nenhum tempo de WOD foi de fato contado ainda.
      updated = await prisma.boxLiveState.update({
        where: { boxId },
        data: { timerStatus: "IDLE", timerStartedAt: null, accumulatedSeconds: 0 },
      });
    }
  } else {
    updated = await prisma.boxLiveState.update({
      where: { boxId },
      data: { timerStatus: "IDLE", timerStartedAt: null, accumulatedSeconds: 0 },
    });
  }

  return formatLiveDashboard(updated);
}
