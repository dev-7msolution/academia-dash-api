import type { FastifyReply, FastifyRequest } from "fastify";
import { createBoxSchema } from "./box.schema.js";
import { createBox, getBoxDetail, listMyBoxes } from "./box.service.js";

export async function create(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const input = createBoxSchema.parse(request.body);
  const box = await createBox(sub, input);
  return reply.status(201).send(box);
}

export async function listMine(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const boxes = await listMyBoxes(sub);
  return reply.send(boxes);
}

export async function getOne(request: FastifyRequest, reply: FastifyReply) {
  const { sub } = request.user as { sub: string };
  const { boxId } = request.params as { boxId: string };
  const box = await getBoxDetail(sub, boxId);
  return reply.send(box);
}
