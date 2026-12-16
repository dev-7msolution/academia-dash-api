import type { FastifyInstance } from "fastify";
import { create, list, remove } from "./wod-plan.controller.js";

export async function wodPlanRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/wod-plans", create);
  app.get("/boxes/:boxId/wod-plans", list);
  app.delete("/boxes/:boxId/wod-plans/:planId", remove);
}
