import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireOwnerOrCoach } from "../../lib/authz.js";
import { getClassOccurrenceOrThrow } from "../classes/class.service.js";
import { commitWodDraftSchema, parseWodTextSchema } from "./wod-import.schema.js";
import { commitWodDraft, parseWodText } from "./wod-import.service.js";

export async function parse(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const input = parseWodTextSchema.parse(request.body);
  const draft = await parseWodText(input.text);
  return reply.send(draft);
}

export async function commit(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const draft = commitWodDraftSchema.parse(request.body);
  const result = await commitWodDraft(boxId, classId, draft);
  return reply.status(201).send(result);
}
