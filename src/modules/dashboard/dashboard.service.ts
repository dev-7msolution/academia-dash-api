import { prisma } from "../../lib/prisma.js";
import { parseDayRange } from "../../lib/date-range.js";

export async function getDailyDashboard(boxId: string, date?: string) {
  const { start, end, date: resolvedDate } = parseDayRange(date);

  const occurrences = await prisma.classOccurrence.findMany({
    where: { boxId, scheduledAt: { gte: start, lte: end } },
    include: {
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
    },
    orderBy: { scheduledAt: "asc" },
  });

  const formatBlock = (kind: "WARMUP" | "SKILL", occurrenceBlocks: (typeof occurrences)[number]["blocks"]) => {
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
  };

  const classes = occurrences.map((occurrence) => ({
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
  }));

  return { boxId, date: resolvedDate, classes };
}
