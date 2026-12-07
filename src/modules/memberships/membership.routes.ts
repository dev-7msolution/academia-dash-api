import type { FastifyInstance } from "fastify";
import { create, list, remove } from "./membership.controller.js";

export async function membershipRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/members", create);
  app.get("/boxes/:boxId/members", list);
  app.delete("/boxes/:boxId/members/:membershipId", remove);
}
