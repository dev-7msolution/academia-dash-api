import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { parseDayRange } from "../../lib/date-range.js";
import { materializeDraftForClasses, type MaterializeDraftResult } from "../wod-import/wod-materializer.js";
import type { WodDraft } from "../wod-import/wod-import.schema.js";
import type { CreateWodPlanInput } from "./wod-plan.schema.js";

async function findMatchingClassIds(boxId: string, date: string, title: string | null): Promise<string[]> {
  const { start, end } = parseDayRange(date);
  const classes = await prisma.classOccurrence.findMany({
    where: {
      boxId,
      scheduledAt: { gte: start, lte: end },
      ...(title ? { title: { equals: title, mode: "insensitive" } } : {}),
    },
    select: { id: true },
  });
  return classes.map((c) => c.id);
}

export async function createWodPlan(boxId: string, input: CreateWodPlanInput) {
  const { date } = parseDayRange(input.date);

  const plan = await prisma.wodPlan.create({
    data: { boxId, date, title: input.title, draft: input.draft as unknown as Prisma.InputJsonValue },
  });

  // Se já existem aulas dessa data (ex: planejando pro próprio dia, depois
  // do sync), aplica imediatamente — não fica esperando a próxima aula
  // nova aparecer pra valer o que já existe agora.
  const classIds = await findMatchingClassIds(boxId, plan.date, plan.title);
  const appliedTo: MaterializeDraftResult[] =
    classIds.length > 0 ? await materializeDraftForClasses(boxId, classIds, input.draft, plan.id) : [];

  return { plan, appliedTo };
}

export async function listWodPlans(boxId: string, date?: string) {
  const normalizedDate = date ? parseDayRange(date).date : undefined;
  return prisma.wodPlan.findMany({
    where: { boxId, ...(normalizedDate ? { date: normalizedDate } : {}) },
    orderBy: { createdAt: "desc" },
  });
}

export async function deleteWodPlan(boxId: string, planId: string): Promise<void> {
  const plan = await prisma.wodPlan.findUnique({ where: { id: planId } });
  if (!plan || plan.boxId !== boxId) {
    throw new AppError("Plano não encontrado", 404);
  }
  await prisma.wodPlan.delete({ where: { id: planId } });
}

/**
 * Chamado logo depois que uma ClassOccurrence nova é criada (sync do
 * NextFit ou criação manual) — procura um WodPlan pendente pra data dela
 * e aplica automaticamente, se achar. Nunca lança: é best-effort e não
 * deve derrubar a criação da aula se algo der errado aqui.
 */
export async function applyPendingPlansToClass(classOccurrence: {
  id: string;
  boxId: string;
  scheduledAt: Date;
  title: string | null;
}): Promise<void> {
  try {
    const date = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(classOccurrence.scheduledAt);

    const plans = await prisma.wodPlan.findMany({ where: { boxId: classOccurrence.boxId, date } });
    if (plans.length === 0) return;

    // Prioriza o plano com title específico batendo com esta aula; só cai
    // pro plano "coringa" (title null) se não houver um mais específico.
    const specific = classOccurrence.title
      ? plans.find((p) => p.title?.toLowerCase() === classOccurrence.title!.toLowerCase())
      : undefined;
    const catchAll = plans.find((p) => p.title === null);
    const plan = specific ?? catchAll;
    if (!plan) return;

    await materializeDraftForClasses(
      classOccurrence.boxId,
      [classOccurrence.id],
      plan.draft as unknown as WodDraft,
      plan.id,
    );
  } catch (error) {
    console.error(`[wod-plans] falhou ao aplicar plano pendente na aula ${classOccurrence.id}:`, error);
  }
}
