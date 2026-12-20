# HSC Question Bank & Exam Platform

Authoritative spec: `docs/02_PRD_v1.0.1.md`. Working rules: `CLAUDE.md` (commands are listed there).

```
apps/web                Next.js App Router (UI + API), standalone build
apps/worker             pg-boss worker (same image as web, different entrypoint)
packages/db             Prisma schema, migrations, client factory, UUIDv7 helper, health helpers
packages/runtime        Structured JSON logger (with redaction) and Zod env parsing
packages/content-format Placeholder (P1-S4/S6)
tools/content-cli       Placeholder for the offline AI CLI (P1-S7), the only place AI is allowed
infra/                  Dockerfile, production and dev Compose, postgres/nginx/systemd config
```

Quick start: `pnpm install && pnpm db:generate`, start the dev DB
(`docker compose -f infra/docker-compose.dev.yml up -d --wait db`), copy `.env.example` to `.env`,
`pnpm db:migrate`, `pnpm dev`. Health: `/api/health` (liveness), `/api/health/ready` (DB + migrations).
