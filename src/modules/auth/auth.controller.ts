import type { FastifyReply, FastifyRequest } from "fastify";
import { loginSchema, registerSchema } from "./auth.schema.js";
import { registerUser, validateCredentials } from "./auth.service.js";

export async function register(request: FastifyRequest, reply: FastifyReply) {
  const input = registerSchema.parse(request.body);
  const user = await registerUser(input);
  return reply.status(201).send(user);
}

export async function login(request: FastifyRequest, reply: FastifyReply) {
  const input = loginSchema.parse(request.body);
  const user = await validateCredentials(input);
  const token = request.server.jwt.sign({ sub: user.id, email: user.email });
  return reply.send({ user, token });
}
