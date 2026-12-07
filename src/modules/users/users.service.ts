import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";

export async function getUserProfile(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, createdAt: true },
  });

  if (!user) {
    throw new AppError("Usuário não encontrado", 404);
  }

  return user;
}
