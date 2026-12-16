import type { FastifyInstance } from "fastify";
import { commit, parse } from "./wod-import.controller.js";

export async function wodImportRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/classes/:classId/wod-import/parse", parse);
  app.post("/boxes/:boxId/classes/:classId/wod-import/commit", commit);
}
