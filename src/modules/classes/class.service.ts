import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import type { CreateClassInput, CreateWodInput } from "./class.schema.js";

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

export async function listClassOccurrences(boxId: string) {
  return prisma.classOccurrence.findMany({
    where: { boxId },
    include: {
      coach: { include: { user: { select: { id: true, name: true } } } },
      wod: true,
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
