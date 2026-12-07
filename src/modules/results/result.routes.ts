import type { FastifyInstance } from "fastify";
import { create, update } from "./result.controller.js";

export async function resultRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/checkins/:checkinId/results", create);
  app.patch("/checkins/:checkinId/results", update);
}
