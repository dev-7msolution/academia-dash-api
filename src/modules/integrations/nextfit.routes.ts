import type { FastifyInstance } from "fastify";
import { connect, disconnect, status } from "./nextfit.controller.js";

export async function nextfitRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.put("/boxes/:boxId/integrations/nextfit", connect);
  app.get("/boxes/:boxId/integrations/nextfit", status);
  app.delete("/boxes/:boxId/integrations/nextfit", disconnect);
}
