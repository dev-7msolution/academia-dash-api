import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import type { CreateBoxInput } from "./box.schema.js";

// Nunca inclui nextfitApiKey — é um segredo e não deve sair da aplicação
// por nenhuma rota de leitura de Box (ver módulo integrations/nextfit).
const BOX_SELECT = {
  id: true,
  name: true,
  ownerId: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function createBox(ownerId: string, input: CreateBoxInput) {
  return prisma.box.create({
    data: { name: input.name, ownerId },
    select: BOX_SELECT,
  });
}

export async function listMyBoxes(userId: string) {
  const [owned, memberships] = await Promise.all([
    prisma.box.findMany({ where: { ownerId: userId }, select: BOX_SELECT }),
    prisma.boxMembership.findMany({
      where: { userId },
      include: { box: { select: BOX_SELECT } },
    }),
  ]);

  const memberBoxes = memberships.map((m) => ({ ...m.box, myRole: m.role }));
  const ownedWithRole = owned.map((b) => ({ ...b, myRole: "OWNER" as const }));

  // Se o usuário é owner E tem membership (ex: também treina), OWNER
  // prevalece — por isso ownedWithRole é escrito por último no Map,
  // sobrescrevendo uma entrada de memberBoxes para o mesmo box.
  const byId = new Map<string, (typeof ownedWithRole)[number] | (typeof memberBoxes)[number]>();
  for (const box of [...memberBoxes, ...ownedWithRole]) {
    byId.set(box.id, box);
  }

  return [...byId.values()];
}

export async function getBoxDetail(userId: string, boxId: string) {
  const box = await prisma.box.findUnique({ where: { id: boxId }, select: BOX_SELECT });
  if (!box) {
    throw new AppError("Box não encontrado", 404);
  }

  if (box.ownerId === userId) {
    return { ...box, myRole: "OWNER" as const };
  }

  const membership = await prisma.boxMembership.findFirst({ where: { userId, boxId } });
  if (!membership) {
    throw new AppError("Você não pertence a este box", 403);
  }

  return { ...box, myRole: membership.role };
}
