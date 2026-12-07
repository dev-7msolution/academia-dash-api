import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireBoxAccess } from "../../lib/authz.js";
import { getClassRanking, getMonthlyRanking } from "./ranking.service.js";

export async function classRanking(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const ranking = await getClassRanking(boxId, classId);
  return reply.send(ranking);
}

export async function monthlyRanking(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const { month } = request.query as { month?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const targetMonth = month ?? new Date().toISOString().slice(0, 7);
  const ranking = await getMonthlyRanking(boxId, targetMonth);
  return reply.send(ranking);
}
