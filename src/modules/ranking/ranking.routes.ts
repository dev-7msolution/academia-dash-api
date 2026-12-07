import type { FastifyInstance } from "fastify";
import { classRanking, monthlyRanking } from "./ranking.controller.js";

export async function rankingRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/boxes/:boxId/classes/:classId/ranking", classRanking);
  app.get("/boxes/:boxId/ranking", monthlyRanking);
}
