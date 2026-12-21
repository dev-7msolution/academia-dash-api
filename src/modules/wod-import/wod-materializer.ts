import crypto from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { AppError } from "../../errors/AppError.js";
import { createClassBlock, createWod } from "../classes/class.service.js";
import type { ClassBlockKindParam } from "../classes/class.schema.js";
import type { WodDraft } from "./wod-import.schema.js";

/**
 * Resolve nomes de movimento contra o catálogo do box (global + custom),
 * criando um Movement novo quando o nome ainda não existe. Preenche
 * `cache` (chave: nome em minúsculas) pra reaproveitar entre várias
 * aulas/draft sem repetir a busca.
 */
export async function resolveMovementIds(
  boxId: string,
  movementNames: string[],
  cache: Map<string, string>,
): Promise<void> {
  for (const rawName of movementNames) {
    const name = rawName.trim();
    const key = name.toLowerCase();
    if (cache.has(key)) continue;

    const existing = await prisma.movement.findFirst({
      where: { OR: [{ boxId: null }, { boxId }], name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      cache.set(key, existing.id);
      continue;
    }

    try {
      const created = await prisma.movement.create({ data: { name, category: "OTHER", boxId } });
      cache.set(key, created.id);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        const recovered = await prisma.movement.findFirst({ where: { boxId, name } });
        if (recovered) {
          cache.set(key, recovered.id);
          continue;
        }
      }
      throw error;
    }
  }
}

// A saída estruturada da LLM às vezes devolve "" em vez de omitir um
// campo opcional — normaliza pra undefined antes de gravar no banco.
export function orUndefined(value: string | undefined): string | undefined {
  return value && value.trim() ? value.trim() : undefined;
}

function toMovementInputs(movements: WodDraft["wodParts"][number]["movements"], cache: Map<string, string>) {
  return movements.map((movement, index) => ({
    movementId: cache.get(movement.name.trim().toLowerCase())!,
    order: index + 1,
    reps: movement.reps,
    note: orUndefined(movement.note),
  }));
}

export function collectMovementNames(draft: WodDraft): string[] {
  return [
    ...(draft.warmup?.movements ?? []),
    ...(draft.skill?.movements ?? []),
    ...(draft.advanced?.movements ?? []),
    ...draft.wodParts.flatMap((part) => part.movements),
  ].map((movement) => movement.name);
}

export async function createBlocksAndWodForClass(
  classOccurrenceId: string,
  draft: WodDraft,
  movementCache: Map<string, string>,
  importBatchId: string,
) {
  const blocks: Partial<Record<ClassBlockKindParam, Awaited<ReturnType<typeof createClassBlock>>>> = {};

  for (const kind of ["warmup", "skill", "advanced"] as const) {
    const block = draft[kind];
    if (!block) continue;
    blocks[kind] = await createClassBlock(
      classOccurrenceId,
      kind,
      {
        title: orUndefined(block.title),
        notes: orUndefined(block.notes),
        movements: toMovementInputs(block.movements, movementCache),
      },
      importBatchId,
    );
  }

  const wod = await createWod(
    classOccurrenceId,
    {
      title: orUndefined(draft.wodTitle),
      notes: orUndefined(draft.wodNotes),
      parts: draft.wodParts.map((part, index) => ({
        order: index + 1,
        scoreType: part.scoreType,
        scheme: part.scheme,
        timeCapSeconds: part.timeCapSeconds,
        movements: toMovementInputs(part.movements, movementCache),
      })),
    },
    importBatchId,
  );

  return { ...blocks, wod };
}

export type MaterializeDraftResult =
  | ({ classOccurrenceId: string; status: "created" } & Awaited<ReturnType<typeof createBlocksAndWodForClass>>)
  | { classOccurrenceId: string; status: "not_found" }
  | { classOccurrenceId: string; status: "skipped"; reason: string };

/**
 * Aplica o mesmo draft a várias aulas de uma vez, reaproveitando um único
 * resolve de catálogo de movimentos entre todas. Não aborta o lote inteiro
 * se uma aula específica já tiver WOD/bloco (fica "skipped") ou não
 * pertencer ao box (fica "not_found").
 *
 * Todo mundo criado nesta chamada compartilha `importBatchId` — permite
 * que editar o WOD/bloco de uma aula depois propague pras outras que
 * receberam o mesmo draft junto (ver updateWod/updateClassBlock em
 * class.service.ts). Passe o `id` do WodPlan quando vier de um plano
 * (`createWodPlan`/`applyPendingPlansToClass`) pra que aulas futuras que
 * ainda vão casar com esse mesmo plano entrem na mesma família; omita pra
 * um `apply` avulso do wod-import, que gera um lote novo por chamada.
 */
export async function materializeDraftForClasses(
  boxId: string,
  classOccurrenceIds: string[],
  draft: WodDraft,
  importBatchId: string = crypto.randomUUID(),
): Promise<MaterializeDraftResult[]> {
  const classes = await prisma.classOccurrence.findMany({
    where: { id: { in: classOccurrenceIds }, boxId },
    select: { id: true },
  });
  const foundIds = new Set(classes.map((c) => c.id));

  const movementCache = new Map<string, string>();
  await resolveMovementIds(boxId, collectMovementNames(draft), movementCache);

  const results: MaterializeDraftResult[] = [];
  for (const classOccurrenceId of classOccurrenceIds) {
    if (!foundIds.has(classOccurrenceId)) {
      results.push({ classOccurrenceId, status: "not_found" });
      continue;
    }

    try {
      const created = await createBlocksAndWodForClass(classOccurrenceId, draft, movementCache, importBatchId);
      results.push({ classOccurrenceId, status: "created", ...created });
    } catch (error) {
      if (error instanceof AppError) {
        results.push({ classOccurrenceId, status: "skipped", reason: error.message });
        continue;
      }
      throw error;
    }
  }

  return results;
}
