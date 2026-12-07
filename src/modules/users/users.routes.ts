import type { FastifyInstance } from "fastify";
import { me } from "./users.controller.js";

export async function usersRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/me", me);
}
