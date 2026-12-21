import type { FastifyReply, FastifyRequest } from "fastify";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
} from "./auth.schema.js";
import {
  registerUser,
  requestPasswordReset,
  resetPassword,
  validateCredentials,
} from "./auth.service.js";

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

export async function forgotPassword(request: FastifyRequest, reply: FastifyReply) {
  const input = forgotPasswordSchema.parse(request.body);
  await requestPasswordReset(input);
  return reply.send({ message: "Se o e-mail existir, enviaremos um link de recuperação" });
}

export async function resetPasswordHandler(request: FastifyRequest, reply: FastifyReply) {
  const input = resetPasswordSchema.parse(request.body);
  await resetPassword(input);
  return reply.send({ message: "Senha atualizada com sucesso" });
}
