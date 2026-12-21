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

export async function createWod(classOccurrenceId: string, input: CreateWodInput) {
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
  const existing = await prisma.wod.findUnique({
    where: { classOccurrenceId },
    include: { parts: true },
  });
  if (!existing) {
    throw new AppError("Esta aula ainda não tem WOD cadastrado", 404);
  }

  // Casamos partes existentes com as do payload pelo `order` — assim quem
  // só muda scheme/movimentos mantém o mesmo WodPart.id, e `Result`s já
  // lançados continuam válidos. Só bloqueamos quando a parte removida já
  // tem resultado (não dá pra apagar sem perder o que foi rankeado).
  const existingByOrder = new Map(existing.parts.map((part) => [part.order, part]));
  const incomingOrders = new Set(input.parts.map((part) => part.order));
  const removedParts = existing.parts.filter((part) => !incomingOrders.has(part.order));

  if (removedParts.length > 0) {
    const resultsOnRemoved = await prisma.result.count({
      where: { wodPartId: { in: removedParts.map((part) => part.id) } },
    });
    if (resultsOnRemoved > 0) {
      throw new AppError(
        "Não é possível remover uma parte que já tem resultados registrados — edite-a em vez de removê-la",
        409,
      );
    }
  }

  try {
    return await prisma.$transaction(async (tx) => {
      if (removedParts.length > 0) {
        const removedPartIds = removedParts.map((part) => part.id);
        // Estado de exibição (TV) apontando pra uma parte removida — só
        // reseta, não tem resultado em jogo aqui.
        await tx.boxLiveState.updateMany({
          where: { activeWodPartId: { in: removedPartIds } },
          data: { activeWodPartId: null },
        });
        await tx.wodPartMovement.deleteMany({ where: { wodPartId: { in: removedPartIds } } });
        await tx.wodPart.deleteMany({ where: { id: { in: removedPartIds } } });
      }

      for (const part of input.parts) {
        const existingPart = existingByOrder.get(part.order);

        if (!existingPart) {
          await tx.wodPart.create({
            data: {
              wodId: existing.id,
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
        where: { id: existing.id },
        data: { title: input.title ?? null, notes: input.notes ?? null },
      });

      return tx.wod.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          parts: { include: { movements: { include: { movement: true } } }, orderBy: { order: "asc" } },
        },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AppError("Algum movementId informado não existe", 400);
    }
    throw error;
  }
}

export async function createClassBlock(
  classOccurrenceId: string,
  kindParam: ClassBlockKindParam,
  input: CreateClassBlockInput,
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

  const existing = await prisma.classBlock.findUnique({
    where: { classOccurrenceId_kind: { classOccurrenceId, kind } },
  });
  if (!existing) {
    throw new AppError(`Esta aula ainda não tem bloco de ${kindParam} cadastrado`, 404);
  }

  // Bloco não tem resultado/ranking associado (diferente do Wod) — seguro
  // substituir tudo de uma vez, sem precisar casar por order.
  try {
    return await prisma.$transaction(async (tx) => {
      await tx.classBlockMovement.deleteMany({ where: { classBlockId: existing.id } });

      return tx.classBlock.update({
        where: { id: existing.id },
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
        include: { movements: { include: { movement: true }, orderBy: { order: "asc" } } },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      throw new AppError("Algum movementId informado não existe", 400);
    }
    throw error;
  }
}
