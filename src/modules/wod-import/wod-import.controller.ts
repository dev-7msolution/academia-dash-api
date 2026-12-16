import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireOwnerOrCoach } from "../../lib/authz.js";
import { applyWodDraftSchema, parseWodTextSchema } from "./wod-import.schema.js";
import { applyWodDraftToClasses, parseWodText } from "./wod-import.service.js";

export async function parse(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  const input = parseWodTextSchema.parse(request.body);
  const draft = await parseWodText(input.text);
  return reply.send(draft);
}

export async function apply(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  const input = applyWodDraftSchema.parse(request.body);
  const results = await applyWodDraftToClasses(boxId, input.classOccurrenceIds, input.draft);
  return reply.status(201).send({ results });
}
