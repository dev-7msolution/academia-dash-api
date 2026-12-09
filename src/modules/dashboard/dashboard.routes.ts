import type { FastifyInstance } from "fastify";
import { daily, live, liveTimer, setLive } from "./dashboard.controller.js";

export async function dashboardRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.get("/boxes/:boxId/dashboard/daily", daily);
  app.get("/boxes/:boxId/dashboard/live", live);
  app.put("/boxes/:boxId/dashboard/live/selection", setLive);
  app.post("/boxes/:boxId/dashboard/live/timer", liveTimer);
}
