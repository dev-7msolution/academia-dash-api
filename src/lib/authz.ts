import { prisma } from "./prisma.js";
import { AppError } from "../errors/AppError.js";

export async function getBoxOrThrow(boxId: string) {
  const box = await prisma.box.findUnique({ where: { id: boxId } });
  if (!box) {
    throw new AppError("Box não encontrado", 404);
  }
  return box;
}

export function assertIsOwner(userId: string, box: { ownerId: string }) {
  if (box.ownerId !== userId) {
    throw new AppError("Apenas o dono do box pode realizar esta ação", 403);
  }
}

export async function findMembership(
  userId: string,
  boxId: string,
  role: "COACH" | "STUDENT",
) {
  return prisma.boxMembership.findUnique({
    where: { userId_boxId_role: { userId, boxId, role } },
  });
}

export async function requireMembership(
  userId: string,
  boxId: string,
  role: "COACH" | "STUDENT",
) {
  const membership = await findMembership(userId, boxId, role);
  if (!membership) {
    throw new AppError(`Usuário não é ${role === "COACH" ? "coach" : "aluno"} deste box`, 403);
  }
  return membership;
}

export async function requireOwnerOrCoach(userId: string, box: { ownerId: string; id: string }) {
  if (box.ownerId === userId) {
    return;
  }
  const coach = await findMembership(userId, box.id, "COACH");
  if (!coach) {
    throw new AppError("Apenas o dono do box ou um coach pode realizar esta ação", 403);
  }
}

/** Qualquer vínculo com o box (owner, coach ou aluno) — uso em endpoints de leitura. */
export async function requireBoxAccess(userId: string, box: { ownerId: string; id: string }) {
  if (box.ownerId === userId) {
    return "OWNER" as const;
  }
  const membership = await prisma.boxMembership.findFirst({ where: { userId, boxId: box.id } });
  if (!membership) {
    throw new AppError("Você não pertence a este box", 403);
  }
  return membership.role;
}
