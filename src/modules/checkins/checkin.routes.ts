import type { FastifyInstance } from "fastify";
import { channelSummary, create, list, listByBox } from "./checkin.controller.js";

export async function checkinRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/classes/:classId/checkins", create);
  app.get("/boxes/:boxId/classes/:classId/checkins", list);
  app.get("/boxes/:boxId/checkins", listByBox);
  app.get("/boxes/:boxId/checkins/summary", channelSummary);
}
