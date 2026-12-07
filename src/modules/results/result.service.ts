import type { ScoreType } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import type { UpsertResultInput } from "./result.schema.js";

// Mapeia o tipo de pontuação da parte do WOD para o campo normalizado
// obrigatório no resultado, usado depois para ordenar o ranking sem
// precisar parsear o texto exibido (valueRaw).
const REQUIRED_FIELD_BY_SCORE_TYPE: Record<ScoreType, keyof UpsertResultInput> = {
  FOR_TIME: "valueSeconds",
  AMRAP: "valueReps",
  ROUNDS_REPS: "valueReps",
  EMOM: "valueReps",
  MAX_LOAD: "valueLoad",
};

function assertValueMatchesScoreType(scoreType: ScoreType, input: UpsertResultInput) {
  const field = REQUIRED_FIELD_BY_SCORE_TYPE[scoreType];
  if (input[field] === undefined) {
    throw new AppError(`Para o tipo de pontuação ${scoreType}, o campo "${field}" é obrigatório`, 400);
  }
}

async function getOwnedCheckinWithWodPart(userId: string, checkinId: string, wodPartId: string) {
  const checkin = await prisma.checkin.findUnique({
    where: { id: checkinId },
    include: { student: true, result: true },
  });

  if (!checkin) {
    throw new AppError("Check-in não encontrado", 404);
  }
  if (checkin.student.userId !== userId) {
    throw new AppError("Você só pode lançar resultado do seu próprio check-in", 403);
  }

  const wodPart = await prisma.wodPart.findUnique({
    where: { id: wodPartId },
    include: { wod: true },
  });
  if (!wodPart || wodPart.wod.classOccurrenceId !== checkin.classOccurrenceId) {
    throw new AppError("wodPartId não pertence à aula deste check-in", 400);
  }

  return { checkin, wodPart };
}

export async function createResult(userId: string, checkinId: string, input: UpsertResultInput) {
  const { checkin, wodPart } = await getOwnedCheckinWithWodPart(userId, checkinId, input.wodPartId);

  if (checkin.result) {
    throw new AppError("Resultado já lançado para este check-in — use PATCH para corrigir", 409);
  }

  assertValueMatchesScoreType(wodPart.scoreType, input);

  return prisma.result.create({
    data: {
      checkinId,
      wodPartId: input.wodPartId,
      category: input.category,
      valueRaw: input.valueRaw,
      valueSeconds: input.valueSeconds,
      valueReps: input.valueReps,
      valueLoad: input.valueLoad,
    },
  });
}

export async function updateResult(userId: string, checkinId: string, input: UpsertResultInput) {
  const { checkin, wodPart } = await getOwnedCheckinWithWodPart(userId, checkinId, input.wodPartId);

  if (!checkin.result) {
    throw new AppError("Nenhum resultado lançado ainda — use POST para criar", 404);
  }

  assertValueMatchesScoreType(wodPart.scoreType, input);

  return prisma.result.update({
    where: { checkinId },
    data: {
      wodPartId: input.wodPartId,
      category: input.category,
      valueRaw: input.valueRaw,
      valueSeconds: input.valueSeconds ?? null,
      valueReps: input.valueReps ?? null,
      valueLoad: input.valueLoad ?? null,
    },
  });
}
