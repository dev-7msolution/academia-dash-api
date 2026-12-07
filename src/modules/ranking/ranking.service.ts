import type { ResultCategory, ScoreType } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { parseMonthRange } from "../../lib/date-range.js";

type ResultWithStudent = {
  id: string;
  valueRaw: string;
  valueSeconds: number | null;
  valueReps: number | null;
  valueLoad: number | null;
  category: ResultCategory;
  checkin: {
    student: {
      id: string;
      user: { id: string; name: string };
    };
  };
};

// FOR_TIME: menor tempo vence. MAX_LOAD: maior carga vence.
// AMRAP/ROUNDS_REPS/EMOM: mais reps/rounds vence.
function compareResults(a: ResultWithStudent, b: ResultWithStudent, scoreType: ScoreType) {
  if (scoreType === "FOR_TIME") {
    return (a.valueSeconds ?? Infinity) - (b.valueSeconds ?? Infinity);
  }
  if (scoreType === "MAX_LOAD") {
    return (b.valueLoad ?? -Infinity) - (a.valueLoad ?? -Infinity);
  }
  return (b.valueReps ?? -Infinity) - (a.valueReps ?? -Infinity);
}

function rankByCategory(results: ResultWithStudent[], scoreType: ScoreType) {
  const byCategory = new Map<ResultCategory, ResultWithStudent[]>();
  for (const result of results) {
    const bucket = byCategory.get(result.category) ?? [];
    bucket.push(result);
    byCategory.set(result.category, bucket);
  }

  const ranking: Record<
    string,
    { position: number; points: number; studentMembershipId: string; userName: string; valueRaw: string }[]
  > = {};

  for (const [category, bucket] of byCategory) {
    const sorted = [...bucket].sort((a, b) => compareResults(a, b, scoreType));
    ranking[category] = sorted.map((result, index) => ({
      position: index + 1,
      points: sorted.length - index,
      studentMembershipId: result.checkin.student.id,
      userName: result.checkin.student.user.name,
      valueRaw: result.valueRaw,
    }));
  }

  return ranking;
}

export async function getClassRanking(boxId: string, classId: string) {
  const occurrence = await prisma.classOccurrence.findUnique({
    where: { id: classId },
    include: {
      wod: {
        include: {
          parts: {
            orderBy: { order: "asc" },
            include: {
              results: {
                include: {
                  checkin: { include: { student: { include: { user: { select: { id: true, name: true } } } } } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!occurrence || occurrence.boxId !== boxId) {
    throw new AppError("Aula não encontrada", 404);
  }
  if (!occurrence.wod) {
    return { classOccurrenceId: classId, parts: [] };
  }

  const parts = occurrence.wod.parts.map((part) => ({
    wodPartId: part.id,
    order: part.order,
    scoreType: part.scoreType,
    scheme: part.scheme,
    timeCapSeconds: part.timeCapSeconds,
    ranking: rankByCategory(part.results, part.scoreType),
  }));

  return { classOccurrenceId: classId, parts };
}

export async function getMonthlyRanking(boxId: string, month: string) {
  const { start, end } = parseMonthRange(month);

  const wodParts = await prisma.wodPart.findMany({
    where: {
      wod: { classOccurrence: { boxId, scheduledAt: { gte: start, lt: end } } },
    },
    include: {
      results: {
        include: {
          checkin: { include: { student: { include: { user: { select: { id: true, name: true } } } } } },
        },
      },
    },
  });

  const totals = new Map<
    ResultCategory,
    Map<string, { studentMembershipId: string; userName: string; totalPoints: number }>
  >();

  for (const part of wodParts) {
    const rankedByCategory = rankByCategory(part.results, part.scoreType);
    for (const [category, entries] of Object.entries(rankedByCategory) as [ResultCategory, ReturnType<typeof rankByCategory>[ResultCategory]][]) {
      const bucket = totals.get(category) ?? new Map();
      for (const entry of entries) {
        const current = bucket.get(entry.studentMembershipId) ?? {
          studentMembershipId: entry.studentMembershipId,
          userName: entry.userName,
          totalPoints: 0,
        };
        current.totalPoints += entry.points;
        bucket.set(entry.studentMembershipId, current);
      }
      totals.set(category, bucket);
    }
  }

  const leaderboard: Record<string, { studentMembershipId: string; userName: string; totalPoints: number }[]> = {};
  for (const [category, bucket] of totals) {
    leaderboard[category] = [...bucket.values()].sort((a, b) => b.totalPoints - a.totalPoints);
  }

  return { boxId, month, leaderboard };
}
