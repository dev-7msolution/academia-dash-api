import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireBoxAccess, requireOwnerOrCoach } from "../../lib/authz.js";
import { createMovementSchema, updateMovementSchema } from "./movement.schema.js";
import {
  createCustomMovement,
  listGlobalMovements,
  listMovementsForBox,
  updateCustomMovement,
} from "./movement.service.js";

export async function listGlobal(_request: FastifyRequest, reply: FastifyReply) {
  const movements = await listGlobalMovements();
  return reply.send(movements);
}

export async function listForBox(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const movements = await listMovementsForBox(boxId);
  return reply.send(movements);
}

export async function createForBox(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  const input = createMovementSchema.parse(request.body);
  const movement = await createCustomMovement(boxId, input);
  return reply.status(201).send(movement);
}

export async function updateForBox(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, movementId } = request.params as { boxId: string; movementId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  const input = updateMovementSchema.parse(request.body);
  const movement = await updateCustomMovement(boxId, movementId, input);
  return reply.status(200).send(movement);
}
