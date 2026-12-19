import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { classOccurrenceDashboardInclude, formatDashboardClass } from "./dashboard.service.js";
import type { LiveTimerActionInput, SetLiveSelectionInput } from "./dashboard.schema.js";

const TIMER_STATUS_TO_API = {
  IDLE: "idle",
  RUNNING: "running",
  PAUSED: "paused",
} as const;

const BLOCK_KIND_TO_API = {
  WARMUP: "warmup",
  SKILL: "skill",
  WOD: "wod",
} as const;

const BLOCK_KIND_TO_DB = {
  warmup: "WARMUP",
  skill: "SKILL",
  wod: "WOD",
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
  } else {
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
    if (liveState.timerStatus !== "RUNNING") {
      updated = await prisma.boxLiveState.update({
        where: { boxId },
        data: { timerStatus: "RUNNING", timerStartedAt: now },
      });
    }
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
    }
  } else {
    updated = await prisma.boxLiveState.update({
      where: { boxId },
      data: { timerStatus: "IDLE", timerStartedAt: null, accumulatedSeconds: 0 },
    });
  }

  return formatLiveDashboard(updated);
}
