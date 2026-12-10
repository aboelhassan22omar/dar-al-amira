# Docker development setup

The repository is a pnpm/Turborepo monorepo. Its application boundaries are:

- `apps/storefront`: customer-facing Next.js frontend.
- `apps/admin`: Next.js administration frontend.
- `apps/api`: Fastify backend API.
- `packages/*`: shared database, validation, commerce, storage, UI, and types.

This keeps both frontends and the backend independently deployable without
duplicating their shared code.

## Start everything

```bash
pnpm docker:up
```

Compose waits for PostgreSQL, applies Prisma migrations (there is no seed), then
starts the API, which creates the three categories and, once, the owner's account
from ADMIN_BOOTSTRAP_PASSWORD, and then both frontends. Services have health checks
and persistent named volumes.

On Windows, `docker:up` also works around a Docker Desktop Buildx issue with
non-ASCII project paths by using a temporary drive mapping during the build.

Default host addresses (chosen to avoid the commonly occupied 3000/3001 ports):

| Service | Address |
| --- | --- |
| Storefront | http://localhost:3100 |
| Admin | http://localhost:3101 |
| API | http://localhost:4100 |
| API health | http://localhost:4100/ready |
| Mailpit | http://localhost:18025 |
| MinIO console | http://localhost:19001 |
| PostgreSQL | localhost:55432 |
| Redis | localhost:16379 |

The development admin account defaults to `owner@example.test` /
`development-only-change-me`. Override it in `.env` before first startup.

## Change ports

Copy `.env.example` to `.env`, then change any of `STOREFRONT_PORT`,
`ADMIN_PORT`, `API_PORT`, `POSTGRES_PORT`, `REDIS_PORT`, `MINIO_API_PORT`,
`MINIO_CONSOLE_PORT`, `SMTP_PORT`, or `MAILPIT_PORT`. Compose uses the same
values for browser-facing URLs and API CORS configuration.

## Operations

```bash
pnpm docker:logs
pnpm docker:down
docker compose ps
```

`docker compose down` keeps database, Redis, and MinIO data. To intentionally
remove local data as well, use `docker compose down --volumes`.
