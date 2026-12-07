import type { FastifyReply, FastifyRequest } from "fastify";
import { getBoxOrThrow, assertIsOwner } from "../../lib/authz.js";
import { addMemberSchema } from "./membership.schema.js";
import { addMember, listMembers, removeMember } from "./membership.service.js";

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  assertIsOwner(sub, box);

  const input = addMemberSchema.parse(request.body);
  const membership = await addMember(boxId, input);
  return reply.status(201).send(membership);
}

export async function list(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxOrThrow(boxId);
  assertIsOwner(sub, box);

  const members = await listMembers(boxId);
  return reply.send(members);
}

export async function remove(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId, membershipId } = request.params as { boxId: string; membershipId: string };
  const box = await getBoxOrThrow(boxId);
  assertIsOwner(sub, box);

  await removeMember(boxId, membershipId);
  return reply.status(204).send();
}
