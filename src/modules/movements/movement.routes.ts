import type { FastifyInstance } from "fastify";
import { createForBox, listForBox, listGlobal, updateForBox } from "./movement.controller.js";

export async function movementRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/movements", listGlobal);
  app.get("/boxes/:boxId/movements", listForBox);
  app.post("/boxes/:boxId/movements", createForBox);
  app.put("/boxes/:boxId/movements/:movementId", updateForBox);
}
