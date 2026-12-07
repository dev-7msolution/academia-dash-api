import type { FastifyInstance } from "fastify";
import { create, getOne, listMine } from "./box.controller.js";

export async function boxRoutes(app: FastifyInstance) {
  app.addHook("onRequest", app.authenticate);

  app.post("/", create);
  app.get("/", listMine);
  app.get("/:boxId", getOne);
}
