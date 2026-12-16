import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { ZodError } from "zod";
import { env } from "./env.js";
import { AppError } from "./errors/AppError.js";
import { authRoutes } from "./modules/auth/auth.routes.js";
import { usersRoutes } from "./modules/users/users.routes.js";
import { boxRoutes } from "./modules/boxes/box.routes.js";
import { membershipRoutes } from "./modules/memberships/membership.routes.js";
import { movementRoutes } from "./modules/movements/movement.routes.js";
import { classRoutes } from "./modules/classes/class.routes.js";
import { checkinRoutes } from "./modules/checkins/checkin.routes.js";
import { resultRoutes } from "./modules/results/result.routes.js";
import { rankingRoutes } from "./modules/ranking/ranking.routes.js";
import { nextfitRoutes } from "./modules/integrations/nextfit.routes.js";
import { dashboardRoutes } from "./modules/dashboard/dashboard.routes.js";
import { wodImportRoutes } from "./modules/wod-import/wod-import.routes.js";
import { wodPlanRoutes } from "./modules/wod-plans/wod-plan.routes.js";

declare module "fastify" {
  interface FastifyInstance {
    authenticate: (request: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string; email: string };
  }
}

import type { FastifyRequest, FastifyReply } from "fastify";

export async function buildApp() {
  const app = Fastify({ logger: true });

  await app.register(cors, { origin: true });
  await app.register(jwt, { secret: env.JWT_SECRET });

  app.decorate("authenticate", async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      await request.jwtVerify();
    } catch {
      reply.status(401).send({ message: "Token inválido ou ausente" });
    }
  });

  app.setErrorHandler((error, _request, reply) => {
    if (error instanceof AppError) {
      return reply.status(error.statusCode).send({ message: error.message });
    }

    if (error instanceof ZodError) {
      return reply.status(400).send({
        message: "Dados inválidos",
        issues: error.issues,
      });
    }

    app.log.error(error);
    return reply.status(500).send({ message: "Erro interno do servidor" });
  });

  app.get("/health", async () => ({ status: "ok" }));

  await app.register(authRoutes, { prefix: "/auth" });
  await app.register(usersRoutes, { prefix: "/users" });
  await app.register(boxRoutes, { prefix: "/boxes" });
  await app.register(movementRoutes);
  await app.register(membershipRoutes);
  await app.register(classRoutes);
  await app.register(checkinRoutes);
  await app.register(resultRoutes);
  await app.register(rankingRoutes);
  await app.register(nextfitRoutes);
  await app.register(dashboardRoutes);
  await app.register(wodImportRoutes);
  await app.register(wodPlanRoutes);

  return app;
}
