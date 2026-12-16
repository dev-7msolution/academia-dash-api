import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { parseDayRange } from "../../lib/date-range.js";
import type { ClassBlockKindParam, CreateClassBlockInput, CreateClassInput, CreateWodInput } from "./class.schema.js";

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
