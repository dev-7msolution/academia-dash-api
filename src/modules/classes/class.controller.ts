import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireBoxAccess, requireOwnerOrCoach } from "../../lib/authz.js";
import {
  classBlockKindParamSchema,
  createClassBlockSchema,
  createClassSchema,
  createWodSchema,
  updateClassBlockSchema,
  updateWodSchema,
} from "./class.schema.js";
import {
  createClassBlock,
  createClassOccurrence,
  createWod,
  getClassOccurrenceOrThrow,
  listClassOccurrences,
  updateClassBlock,
  updateWod,
} from "./class.service.js";
import { applyPendingPlansToClass } from "../wod-plans/wod-plan.service.js";

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  const input = createClassSchema.parse(request.body);
  const occurrence = await createClassOccurrence(boxId, input);

  // Aula nova — se o coach já tinha planejado um WOD pra essa data
  // (planejamento semanal adiantado), aplica agora automaticamente.
  await applyPendingPlansToClass(occurrence);

  return reply.status(201).send(occurrence);
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const { date } = request.query as { date?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const occurrences = await listClassOccurrences(boxId, date);
  return reply.send(occurrences);
}

export async function getOne(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const occurrence = await getClassOccurrenceOrThrow(boxId, classId);
  return reply.send(occurrence);
}

export async function createWodForClass(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const input = createWodSchema.parse(request.body);
  const wod = await createWod(classId, input);
  return reply.status(201).send(wod);
}

export async function updateWodForClass(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const input = updateWodSchema.parse(request.body);
  const wod = await updateWod(classId, input);
  return reply.status(200).send(wod);
}

export async function createBlockForClass(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId, kind } = request.params as { boxId: string; classId: string; kind: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const kindParam = classBlockKindParamSchema.parse(kind);
  const input = createClassBlockSchema.parse(request.body);
  const block = await createClassBlock(classId, kindParam, input);
  return reply.status(201).send(block);
}

export async function updateBlockForClass(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId, kind } = request.params as { boxId: string; classId: string; kind: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const kindParam = classBlockKindParamSchema.parse(kind);
  const input = updateClassBlockSchema.parse(request.body);
  const block = await updateClassBlock(classId, kindParam, input);
  return reply.status(200).send(block);
}
