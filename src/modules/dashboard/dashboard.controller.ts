import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, requireBoxAccess } from "../../lib/authz.js";
import { getDailyDashboard } from "./dashboard.service.js";
import { liveTimerActionSchema, setLiveSelectionSchema } from "./dashboard.schema.js";
import { applyLiveTimerAction, getLiveDashboard, setLiveSelection } from "./dashboard.live.service.js";

export async function daily(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const { date } = request.query as { date?: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const dashboard = await getDailyDashboard(boxId, date);
  return reply.send(dashboard);
}

export async function live(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const dashboard = await getLiveDashboard(boxId);
  return reply.send(dashboard);
}

export async function setLive(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const input = setLiveSelectionSchema.parse(request.body);
  const dashboard = await setLiveSelection(boxId, input);
  return reply.send(dashboard);
}

export async function liveTimer(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  await requireBoxAccess(sub, box);

  const input = liveTimerActionSchema.parse(request.body);
  const dashboard = await applyLiveTimerAction(boxId, input);
  return reply.send(dashboard);
}
