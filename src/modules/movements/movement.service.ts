import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import type { CreateMovementInput } from "./movement.schema.js";

export async function listGlobalMovements() {
  return prisma.movement.findMany({ where: { boxId: null }, orderBy: { name: "asc" } });
}

export async function listMovementsForBox(boxId: string) {
  return prisma.movement.findMany({
    where: { OR: [{ boxId: null }, { boxId }] },
    orderBy: { name: "asc" },
  });
}

export async function createCustomMovement(boxId: string, input: CreateMovementInput) {
  try {
    return await prisma.movement.create({ data: { ...input, boxId } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("Este box já tem um movimento com este nome", 409);
    }
    throw error;
  }
}
