import type { FastifyInstance } from "fastify";
import { login, register } from "./auth.controller.js";

export async function authRoutes(app: FastifyInstance) {
  app.post("/register", register);
  app.post("/login", login);
}
