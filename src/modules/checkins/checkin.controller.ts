import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireBoxAccess } from "../../lib/authz.js";
import { getClassOccurrenceOrThrow } from "../classes/class.service.js";
import { createCheckin, getCheckinChannelSummary, listCheckins, listCheckinsByBox } from "./checkin.service.js";

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const checkin = await createCheckin(boxId, classId, sub);
  return reply.status(201).send(checkin);
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, classId } = request.params as { boxId: string; classId: string };
  const { origem } = request.query as { origem?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);
  await getClassOccurrenceOrThrow(boxId, classId);

  const checkins = await listCheckins(classId, origem);
  return reply.send(checkins);
}

export async function listByBox(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const { origem, month } = request.query as { origem?: string; month?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const targetMonth = month ?? new Date().toISOString().slice(0, 7);
  const checkins = await listCheckinsByBox(boxId, targetMonth, origem);
  return reply.send(checkins);
}

export async function channelSummary(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const { month } = request.query as { month?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const targetMonth = month ?? new Date().toISOString().slice(0, 7);
  const summary = await getCheckinChannelSummary(boxId, targetMonth);
  return reply.send(summary);
}
