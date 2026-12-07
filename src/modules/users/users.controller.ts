import type { FastifyReply, FastifyRequest } from "fastify";
import { getUserProfile } from "./users.service.js";

export async function me(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const user = await getUserProfile(sub);
  return reply.send(user);
}
