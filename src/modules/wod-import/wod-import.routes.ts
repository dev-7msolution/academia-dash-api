import type { FastifyInstance } from "fastify";
import { apply, parse } from "./wod-import.controller.js";

export async function wodImportRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/wod-import/parse", parse);
  app.post("/boxes/:boxId/wod-import/apply", apply);
}
