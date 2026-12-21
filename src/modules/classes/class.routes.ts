import type { FastifyInstance } from "fastify";
import {
  create,
  createBlockForClass,
  createWodForClass,
  getOne,
  list,
  updateBlockForClass,
  updateWodForClass,
} from "./class.controller.js";

export async function classRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/boxes/:boxId/classes", create);
  app.get("/boxes/:boxId/classes", list);
  app.get("/boxes/:boxId/classes/:classId", getOne);
  app.post("/boxes/:boxId/classes/:classId/wod", createWodForClass);
  app.put("/boxes/:boxId/classes/:classId/wod", updateWodForClass);
  app.post("/boxes/:boxId/classes/:classId/blocks/:kind", createBlockForClass);
  app.put("/boxes/:boxId/classes/:classId/blocks/:kind", updateBlockForClass);
}
