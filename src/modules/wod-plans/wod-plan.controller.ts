import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireBoxAccess, requireOwnerOrCoach } from "../../lib/authz.js";
import { createWodPlanSchema } from "./wod-plan.schema.js";
import { createWodPlan, deleteWodPlan, listWodPlans } from "./wod-plan.service.js";

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  const input = createWodPlanSchema.parse(request.body);
  const result = await createWodPlan(boxId, input);
  return reply.status(201).send(result);
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const { date } = request.query as { date?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const plans = await listWodPlans(boxId, date);
  return reply.send(plans);
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, planId } = request.params as { boxId: string; planId: string };
  const box = await getBoxOrThrow(boxId);
  await requireOwnerOrCoach(sub, box);

  await deleteWodPlan(boxId, planId);
  return reply.status(204).send();
}
