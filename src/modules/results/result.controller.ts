import type { FastifyReply, FastifyRequest } from "fastify";
import { upsertResultSchema } from "./result.schema.js";
import { createResult, updateResult } from "./result.service.js";

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { checkinId } = request.params as { checkinId: string };
  const input = upsertResultSchema.parse(request.body);

  const result = await createResult(sub, checkinId, input);
  return reply.status(201).send(result);
}

export async function update(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { checkinId } = request.params as { checkinId: string };
  const input = upsertResultSchema.parse(request.body);

  const result = await updateResult(sub, checkinId, input);
  return reply.send(result);
}
