import type { FastifyInstance } from "fastify";
import { forgotPassword, login, register, resetPasswordHandler } from "./auth.controller.js";

export async function authRoutes(app: FastifyInstance) {
  app.post("/register", register);
  app.post("/login", login);
  app.post("/forgot-password", forgotPassword);
  app.post("/reset-password", resetPasswordHandler);
}
