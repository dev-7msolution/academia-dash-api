import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { parseDayRange } from "../../lib/date-range.js";
import type {
  ClassBlockKindParam,
  CreateClassBlockInput,
  CreateClassInput,
  CreateWodInput,
  UpdateClassBlockInput,
  UpdateWodInput,
} from "./class.schema.js";

const CLASS_BLOCK_KIND_TO_DB = { warmup: "WARMUP", skill: "SKILL", advanced: "ADVANCED" } as const;

async function resolveMovementNames(movementIds: string[]): Promise<Map<string, string>> {
  const movements = await prisma.movement.findMany({
    where: { id: { in: movementIds } },
    select: { id: true, name: true },
  });
  return new Map(movements.map((movement) => [movement.id, movement.name]));
}

function toDraftMovements(
  movements: { movementId: string; reps?: string; note?: string }[],
  nameById: Map<string, string>,
) {
  return movements.map((movement) => ({
    name: nameById.get(movement.movementId) ?? "?",
    reps: movement.reps,
    note: movement.note,
  }));
}

/**
 * Se `importBatchId` é o id de um WodPlan ainda existente (não um lote
 * avulso de `wod-import/apply`), atualiza a seção correspondente do
 * `draft` dele — assim uma aula futura que ainda vai casar com esse plano
 * recebe a edição também, em vez da versão antiga congelada no draft.
 */
async function syncPlanDraftIfLinked(
  importBatchId: string | null,
  patch: (draft: Record<string, unknown>) => void,
): Promise<void> {
  if (!importBatchId) return;

  const plan = await prisma.wodPlan.findUnique({ where: { id: importBatchId } });
  if (!plan) return;

  const draft = { ...(plan.draft as Record<string, unknown>) };
  patch(draft);
  await prisma.wodPlan.update({ where: { id: plan.id }, data: { draft: draft as Prisma.InputJsonValue } });
}

export async function createClassOccurrence(boxId: string, input: CreateClassInput) {
  const coachMembership = await prisma.boxMembership.findUnique({
    where: { id: input.coachMembershipId },
  });

  if (!coachMembership || coachMembership.boxId !== boxId || coachMembership.role !== "COACH") {
    throw new AppError("coachMembershipId inválido para este box", 400);
  }

  return prisma.classOccurrence.create({
    data: { boxId, scheduledAt: input.scheduledAt, coachId: input.coachMembershipId, title: input.title },
  });
}

export async function listClassOccurrences(boxId: string, date?: string) {
  const range = date ? parseDayRange(date) : null;

  return prisma.classOccurrence.findMany({
    where: { boxId, ...(range ? { scheduledAt: { gte: range.start, lte: range.end } } : {}) },
    include: {
      coach: { include: { user: { select: { id: true, name: true } } } },
      wod: true,
      blocks: true,
    },
    orderBy: { scheduledAt: "desc" },
  });
}

export async function getClassOccurrenceOrThrow(boxId: string, classId: string) {
  const occurrence = await prisma.classOccurrence.findUnique({
    where: { id: classId },
    include: {
      coach: { include: { user: { select: { id: true, name: true } } } },
      wod: {
        include: {
          parts: {
            include: { movements: { include: { movement: true } } },
            orderBy: { order: "asc" },
          },
        },
      },
      blocks: {
        include: { movements: { include: { movement: true }, orderBy: { order: "asc" } } },
      },
    },
  });

  if (!occurrence || occurrence.boxId !== boxId) {
    throw new AppError("Aula não encontrada", 404);
  }

  return occurrence;
}

export async function createWod(classOccurrenceId: string, input: CreateWodInput, importBatchId?: string) {
  const existing = await prisma.wod.findUnique({ where: { classOccurrenceId } });
  if (existing) {
    throw new AppError("Esta aula já possui um WOD cadastrado", 409);
  }

  try {
    return await prisma.wod.create({
      data: {
        classOccurrenceId,
        title: input.title,
        notes: input.notes,
        importBatchId,
        parts: {
          create: input.parts.map((part) => ({
            order: part.order,
            scoreType: part.scoreType,
            scheme: part.scheme,
            timeCapSeconds: part.timeCapSeconds,
            movements: {
              create: part.movements.map((movement) => ({
                movementId: movement.movementId,
                order: movement.order,
                reps: movement.reps,
                note: movement.note,
              })),
            },
          })),
        },
      },
      include: { parts: { include: { movements: { include: { movement: true } } } } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AppError("Algum movementId informado não existe", 400);
    }
    throw error;
  }
}

export async function updateWod(classOccurrenceId: string, input: UpdateWodInput) {
  const primary = await prisma.wod.findUnique({
    where: { classOccurrenceId },
    include: { parts: true },
  });
  if (!primary) {
    throw new AppError("Esta aula ainda não tem WOD cadastrado", 404);
  }

  // Quando este WOD veio de um `apply` em lote (wod-import ou WodPlan),
  // propaga a edição pra todo mundo que recebeu o mesmo draft junto —
  // senão as aulas "irmãs" ficam divergentes do que acabou de ser editado.
  const targets =
    primary.importBatchId != null
      ? await prisma.wod.findMany({ where: { importBatchId: primary.importBatchId }, include: { parts: true } })
      : [primary];

  const incomingOrders = new Set(input.parts.map((part) => part.order));
  const removalsByTarget = targets.map((target) => ({
    target,
    removedPartIds: target.parts.filter((part) => !incomingOrders.has(part.order)).map((part) => part.id),
  }));

  const allRemovedPartIds = removalsByTarget.flatMap((r) => r.removedPartIds);
  if (allRemovedPartIds.length > 0) {
    const resultsOnRemoved = await prisma.result.count({ where: { wodPartId: { in: allRemovedPartIds } } });
    if (resultsOnRemoved > 0) {
      throw new AppError(
        targets.length > 1
          ? "Não é possível remover uma parte que já tem resultados registrados em alguma das aulas vinculadas — edite-a em vez de removê-la"
          : "Não é possível remover uma parte que já tem resultados registrados — edite-a em vez de removê-la",
        409,
      );
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const { target, removedPartIds } of removalsByTarget) {
        if (removedPartIds.length > 0) {
          // Estado de exibição (TV) apontando pra uma parte removida — só
          // reseta, não tem resultado em jogo aqui.
          await tx.boxLiveState.updateMany({
            where: { activeWodPartId: { in: removedPartIds } },
            data: { activeWodPartId: null },
          });
          await tx.wodPartMovement.deleteMany({ where: { wodPartId: { in: removedPartIds } } });
          await tx.wodPart.deleteMany({ where: { id: { in: removedPartIds } } });
        }

        // Casamos partes existentes com as do payload pelo `order` — assim
        // quem só muda scheme/movimentos mantém o mesmo WodPart.id, e
        // `Result`s já lançados continuam válidos.
        const removedIds = new Set(removedPartIds);
        const existingByOrder = new Map(
          target.parts.filter((part) => !removedIds.has(part.id)).map((part) => [part.order, part]),
        );

        for (const part of input.parts) {
          const existingPart = existingByOrder.get(part.order);

          if (!existingPart) {
            await tx.wodPart.create({
              data: {
                wodId: target.id,
                order: part.order,
                scoreType: part.scoreType,
                scheme: part.scheme,
                timeCapSeconds: part.timeCapSeconds,
                movements: {
                  create: part.movements.map((movement) => ({
                    movementId: movement.movementId,
                    order: movement.order,
                    reps: movement.reps,
                    note: movement.note,
                  })),
                },
              },
            });
            continue;
          }

          await tx.wodPart.update({
            where: { id: existingPart.id },
            data: {
              scoreType: part.scoreType,
              scheme: part.scheme,
              timeCapSeconds: part.timeCapSeconds ?? null,
            },
          });

          // Nada referencia WodPartMovement por fora — seguro apagar e
          // recriar mesmo quando a parte (o WodPart) já tem resultado.
          await tx.wodPartMovement.deleteMany({ where: { wodPartId: existingPart.id } });
          await tx.wodPartMovement.createMany({
            data: part.movements.map((movement) => ({
              wodPartId: existingPart.id,
              movementId: movement.movementId,
              order: movement.order,
              reps: movement.reps,
              note: movement.note,
            })),
          });
        }

        await tx.wod.update({
          where: { id: target.id },
          data: { title: input.title ?? null, notes: input.notes ?? null },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AppError("Algum movementId informado não existe", 400);
    }
    throw error;
  }

  const nameById = await resolveMovementNames(input.parts.flatMap((part) => part.movements.map((m) => m.movementId)));
  await syncPlanDraftIfLinked(primary.importBatchId, (draft) => {
    draft.wodTitle = input.title;
    draft.wodNotes = input.notes;
    draft.wodParts = input.parts.map((part) => ({
      scoreType: part.scoreType,
      scheme: part.scheme,
      timeCapSeconds: part.timeCapSeconds,
      movements: toDraftMovements(part.movements, nameById),
    }));
  });

  const updated = await prisma.wod.findUniqueOrThrow({
    where: { classOccurrenceId },
    include: {
      parts: { include: { movements: { include: { movement: true } } }, orderBy: { order: "asc" } },
    },
  });

  return {
    ...updated,
    alsoUpdatedClassOccurrenceIds: targets
      .map((t) => t.classOccurrenceId)
      .filter((id) => id !== classOccurrenceId),
  };
}

export async function createClassBlock(
  classOccurrenceId: string,
  kindParam: ClassBlockKindParam,
  input: CreateClassBlockInput,
  importBatchId?: string,
) {
  const kind = CLASS_BLOCK_KIND_TO_DB[kindParam];

  const existing = await prisma.classBlock.findUnique({
    where: { classOccurrenceId_kind: { classOccurrenceId, kind } },
  });
  if (existing) {
    throw new AppError(`Esta aula já possui um bloco de ${kindParam} cadastrado`, 409);
  }

  try {
    return await prisma.classBlock.create({
      data: {
        classOccurrenceId,
        kind,
        title: input.title,
        notes: input.notes,
        importBatchId,
        movements: {
          create: input.movements.map((movement) => ({
            movementId: movement.movementId,
            order: movement.order,
            reps: movement.reps,
            note: movement.note,
          })),
        },
      },
      include: { movements: { include: { movement: true }, orderBy: { order: "asc" } } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AppError("Algum movementId informado não existe", 400);
    }
    throw error;
  }
}

export async function updateClassBlock(
  classOccurrenceId: string,
  kindParam: ClassBlockKindParam,
  input: UpdateClassBlockInput,
) {
  const kind = CLASS_BLOCK_KIND_TO_DB[kindParam];

  const primary = await prisma.classBlock.findUnique({
    where: { classOccurrenceId_kind: { classOccurrenceId, kind } },
  });
  if (!primary) {
    throw new AppError(`Esta aula ainda não tem bloco de ${kindParam} cadastrado`, 404);
  }

  // Mesmo lote de `apply` (wod-import ou WodPlan) → propaga pras aulas
  // irmãs. Bloco não tem resultado/ranking associado (diferente do Wod),
  // então a substituição é sempre completa, sem restrição de remoção.
  const targets =
    primary.importBatchId != null
      ? await prisma.classBlock.findMany({ where: { importBatchId: primary.importBatchId, kind } })
      : [primary];

  try {
    await prisma.$transaction(async (tx) => {
      for (const target of targets) {
        await tx.classBlockMovement.deleteMany({ where: { classBlockId: target.id } });
        await tx.classBlock.update({
          where: { id: target.id },
          data: {
            title: input.title ?? null,
            notes: input.notes ?? null,
            movements: {
              create: input.movements.map((movement) => ({
                movementId: movement.movementId,
                order: movement.order,
                reps: movement.reps,
                note: movement.note,
              })),
            },
          },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AppError("Algum movementId informado não existe", 400);
    }
    throw error;
  }

  const nameById = await resolveMovementNames(input.movements.map((movement) => movement.movementId));
  await syncPlanDraftIfLinked(primary.importBatchId, (draft) => {
    draft[kindParam] = {
      title: input.title,
      notes: input.notes,
      movements: toDraftMovements(input.movements, nameById),
    };
  });

  const updated = await prisma.classBlock.findUniqueOrThrow({
    where: { id: primary.id },
    include: { movements: { include: { movement: true }, orderBy: { order: "asc" } } },
  });

  return {
    ...updated,
    alsoUpdatedClassOccurrenceIds: targets
      .map((t) => t.classOccurrenceId)
      .filter((id) => id !== classOccurrenceId),
  };
}
