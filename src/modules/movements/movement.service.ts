import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import type { CreateMovementInput, UpdateMovementInput } from "./movement.schema.js";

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

export async function updateCustomMovement(boxId: string, movementId: string, input: UpdateMovementInput) {
  const existing = await prisma.movement.findUnique({ where: { id: movementId } });
  // boxId null = movimento global do catálogo (seedado) — não dá pra editar
  // por uma rota de box; tratamos igual a "não encontrado" pra não vazar
  // detalhe de outro box.
  if (!existing || existing.boxId !== boxId) {
    throw new AppError("Movimento não encontrado", 404);
  }

  try {
    return await prisma.movement.update({ where: { id: movementId }, data: input });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("Este box já tem um movimento com este nome", 409);
    }
    throw error;
  }
}
