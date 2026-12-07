import type { FastifyInstance } from "fastify";
import { create, createWodForClass, getOne, list } from "./class.controller.js";

export async function classRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/classes", create);
  app.get("/boxes/:boxId/classes", list);
  app.get("/boxes/:boxId/classes/:classId", getOne);
  app.post("/boxes/:boxId/classes/:classId/wod", createWodForClass);
}
