import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { parseDayRange } from "../../lib/date-range.js";

export const classOccurrenceDashboardInclude = {
  coach: { include: { user: { select: { id: true, name: true } } } },
  wod: {
    include: {
      parts: {
        orderBy: { order: "asc" },
        include: {
          movements: { include: { movement: true }, orderBy: { order: "asc" } },
          results: {
            include: {
              checkin: {
                include: { student: { include: { user: { select: { id: true, name: true } } } } },
              },
            },
          },
        },
      },
    },
  },
  blocks: {
    include: { movements: { include: { movement: true }, orderBy: { order: "asc" } } },
  },
} satisfies Prisma.ClassOccurrenceInclude;

type ClassOccurrenceWithDashboardData = Prisma.ClassOccurrenceGetPayload<{
  include: typeof classOccurrenceDashboardInclude;
}>;

function formatBlock(
  kind: "WARMUP" | "SKILL",
  occurrenceBlocks: ClassOccurrenceWithDashboardData["blocks"],
) {
  const block = occurrenceBlocks.find((b) => b.kind === kind);
  if (!block) return null;
  return {
    classBlockId: block.id,
    title: block.title,
    notes: block.notes,
    movements: block.movements.map((blockMovement) => ({
      movementId: blockMovement.movement.id,
      name: blockMovement.movement.name,
      order: blockMovement.order,
      reps: blockMovement.reps,
      note: blockMovement.note,
    })),
  };
}

// Mesmo formato usado na listagem diária — reaproveitado pelo modo TV
// (dashboard.live.service.ts) pra embutir o conteúdo completo da aula
// selecionada, sem depender de ela estar na data corrente.
export function formatDashboardClass(occurrence: ClassOccurrenceWithDashboardData) {
  return {
    classOccurrenceId: occurrence.id,
    scheduledAt: occurrence.scheduledAt,
    title: occurrence.title,
    coachName: occurrence.coach?.user.name ?? null,
    warmup: formatBlock("WARMUP", occurrence.blocks),
    skill: formatBlock("SKILL", occurrence.blocks),
    wod: occurrence.wod
      ? {
          wodId: occurrence.wod.id,
          title: occurrence.wod.title,
          notes: occurrence.wod.notes,
          parts: occurrence.wod.parts.map((part) => ({
            wodPartId: part.id,
            order: part.order,
            scoreType: part.scoreType,
            scheme: part.scheme,
            timeCapSeconds: part.timeCapSeconds,
            movements: part.movements.map((wodPartMovement) => ({
              movementId: wodPartMovement.movement.id,
              name: wodPartMovement.movement.name,
              order: wodPartMovement.order,
              reps: wodPartMovement.reps,
              note: wodPartMovement.note,
            })),
            results: part.results.map((result) => ({
              studentMembershipId: result.checkin.student.id,
              studentName: result.checkin.student.user.name,
              category: result.category,
              valueRaw: result.valueRaw,
              valueSeconds: result.valueSeconds,
              valueReps: result.valueReps,
              valueLoad: result.valueLoad,
            })),
          })),
        }
      : null,
  };
}

export async function getDailyDashboard(boxId: string, date?: string) {
  const { start, end, date: resolvedDate } = parseDayRange(date);

  const occurrences = await prisma.classOccurrence.findMany({
    where: { boxId, scheduledAt: { gte: start, lte: end } },
    include: classOccurrenceDashboardInclude,
    orderBy: { scheduledAt: "asc" },
  });

  const classes = occurrences.map(formatDashboardClass);

  return { boxId, date: resolvedDate, classes };
}
