import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import type { AddMemberInput } from "./membership.schema.js";

export async function addMember(boxId: string, input: AddMemberInput) {
  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    throw new AppError("Nenhum usuário cadastrado com este e-mail", 404);
  }

  // Sem restrição de "um box só": coach pode trabalhar em vários boxes de
  // donos diferentes, aluno pode treinar em vários boxes (TotalPass/
  // Gympass). A única coisa impedida é duplicar o mesmo papel no mesmo box
  // (unique constraint em (userId, boxId, role), tratado no catch abaixo).
  try {
    return await prisma.boxMembership.create({
      data: { boxId, userId: user.id, role: input.role },
      include: { user: { select: { id: true, name: true, email: true } } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("Usuário já possui este papel neste box", 409);
    }
    throw error;
  }
}

export async function listMembers(boxId: string) {
  return prisma.boxMembership.findMany({
    where: { boxId },
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { createdAt: "asc" },
  });
}

export async function removeMember(boxId: string, membershipId: string) {
  const membership = await prisma.boxMembership.findUnique({ where: { id: membershipId } });
  if (!membership || membership.boxId !== boxId) {
    throw new AppError("Membership não encontrado neste box", 404);
  }

  await prisma.boxMembership.delete({ where: { id: membershipId } });
}
