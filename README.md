# Dashboard Cross API

API REST em Node.js + TypeScript + Fastify + Prisma (PostgreSQL) + Zod, com autenticação JWT.

## Stack

- **Fastify** — servidor HTTP
- **Prisma** — ORM / acesso ao PostgreSQL
- **Zod** — validação de schemas (env vars e payloads)
- **@fastify/jwt** + **bcryptjs** — autenticação

## Setup

```bash
npm install
cp .env.example .env   # ajuste DATABASE_URL e JWT_SECRET
npx prisma migrate dev
npm run prisma:seed    # popula o catálogo global de movimentos
npm run dev
```

## Scripts

- `npm run dev` — inicia em modo watch
- `npm run build` / `npm start` — build e start em produção
- `npm run typecheck` — checa os tipos sem emitir arquivos
- `npm run prisma:studio` — abre o Prisma Studio
- `npm run prisma:seed` — popula o catálogo global de movimentos

## Estrutura

Cada módulo de negócio segue o mesmo padrão, em `src/modules/<nome>/`:

```
<nome>.schema.ts      # validação Zod do input
<nome>.service.ts      # regra de negócio + Prisma
<nome>.controller.ts   # handlers HTTP (parse input, chama service, responde)
<nome>.routes.ts        # só registra path + método → controller
```

Módulos: `auth`, `users`, `boxes`, `memberships`, `movements`, `classes`,
`checkins`, `results`, `ranking`.

```
src/
  app.ts            # monta o Fastify (plugins, error handler, registro das rotas)
  server.ts         # ponto de entrada (listen)
  env.ts            # validação das env vars com Zod
  lib/
    prisma.ts        # client do Prisma
    authz.ts          # helpers de autorização por papel dentro do box
  errors/            # AppError + tratamento global
  modules/           # ver padrão acima
```

## Documentação da API

Referência completa de endpoints, modelo de domínio e fluxos de uso (para
o time de frontend) está em [`docs/`](./docs/README.md) — inclui a spec
OpenAPI (`docs/openapi.yaml`).
