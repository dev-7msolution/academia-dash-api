import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, assertIsOwner } from "../../lib/authz.js";
import { setNextfitApiKeySchema } from "./nextfit.schema.js";
import { getStatus, removeApiKey, setApiKey } from "./nextfit.service.js";

export async function connect(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  assertIsOwner(sub, box);

  const input = setNextfitApiKeySchema.parse(request.body);
  const result = await setApiKey(boxId, input);
  return reply.status(201).send(result);
}

export async function status(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  assertIsOwner(sub, box);

  const result = await getStatus(boxId);
  return reply.send(result);
}

export async function disconnect(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  assertIsOwner(sub, box);

  await removeApiKey(boxId);
  return reply.status(204).send();
}
