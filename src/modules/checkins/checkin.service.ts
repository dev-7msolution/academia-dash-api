import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { requireMembership } from "../../lib/authz.js";
import { parseMonthRange } from "../../lib/date-range.js";

export async function createCheckin(boxId: string, classOccurrenceId: string, userId: string) {
  const studentMembership = await requireMembership(userId, boxId, "STUDENT");

  try {
    return await prisma.checkin.create({
      data: { classOccurrenceId, studentId: studentMembership.id },
      include: { student: { include: { user: { select: { id: true, name: true } } } } },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      throw new AppError("Check-in já realizado para esta aula", 409);
    }
    throw error;
  }
}

export async function listCheckins(classOccurrenceId: string, nextfitOrigem?: string) {
  return prisma.checkin.findMany({
    where: { classOccurrenceId, ...(nextfitOrigem ? { nextfitOrigem } : {}) },
    include: {
      student: { include: { user: { select: { id: true, name: true } } } },
      result: true,
    },
    orderBy: { checkedInAt: "asc" },
  });
}

export async function listCheckinsByBox(boxId: string, month: string, nextfitOrigem?: string) {
  const { start, end } = parseMonthRange(month);

  return prisma.checkin.findMany({
    where: {
      classOccurrence: { boxId, scheduledAt: { gte: start, lt: end } },
      ...(nextfitOrigem ? { nextfitOrigem } : {}),
    },
    include: {
      student: { include: { user: { select: { id: true, name: true } } } },
      classOccurrence: { select: { id: true, title: true, scheduledAt: true } },
    },
    orderBy: { checkedInAt: "desc" },
  });
}

export async function getCheckinChannelSummary(boxId: string, month: string) {
  const { start, end } = parseMonthRange(month);

  const checkins = await prisma.checkin.findMany({
    where: { classOccurrence: { boxId, scheduledAt: { gte: start, lt: end } } },
    select: { nextfitOrigem: true, nextfitTipo: true },
  });

  const byOrigem: Record<string, number> = {};
  const byTipo: Record<string, number> = {};
  let appNativo = 0;

  for (const checkin of checkins) {
    if (checkin.nextfitOrigem) {
      byOrigem[checkin.nextfitOrigem] = (byOrigem[checkin.nextfitOrigem] ?? 0) + 1;
    } else {
      appNativo++;
    }
    if (checkin.nextfitTipo) {
      byTipo[checkin.nextfitTipo] = (byTipo[checkin.nextfitTipo] ?? 0) + 1;
    }
  }

  return { boxId, month, total: checkins.length, appNativo, byOrigem, byTipo };
}
