# One image for web and worker (PRD M.2). Built in CI only, never on the VPS (CLAUDE.md).
FROM node:24-slim AS base
RUN npm install -g pnpm@12.17.0 && rm -rf /root/.npm
WORKDIR /repo

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY apps/web/package.json apps/web/
COPY apps/worker/package.json apps/worker/
COPY packages/db/package.json packages/db/
COPY packages/runtime/package.json packages/runtime/
COPY packages/content-format/package.json packages/content-format/
COPY tools/content-cli/package.json tools/content-cli/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @hsc/db generate \
 && pnpm --filter @hsc/web build \
 && pnpm --filter @hsc/worker build \
 && pnpm --filter @hsc/worker deploy --prod --legacy /deploy/worker \
 && pnpm --filter @hsc/db deploy --prod --legacy /deploy/db

FROM node:24-slim AS runtime
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN groupadd -g 1001 app && useradd -u 1001 -g 1001 -M -s /usr/sbin/nologin app
WORKDIR /app
# Web: Next.js standalone (server at apps/web/server.js).
COPY --from=build --chown=1001:1001 /repo/apps/web/.next/standalone ./
COPY --from=build --chown=1001:1001 /repo/apps/web/.next/static ./apps/web/.next/static
# Worker: bundled dist plus its production node_modules.
COPY --from=build --chown=1001:1001 /repo/apps/worker/dist ./apps/worker/dist
COPY --from=build --chown=1001:1001 /deploy/worker/node_modules ./apps/worker/node_modules
# Migrations: SQL, Prisma config and the pinned Prisma CLI for the one-off `migrate` service.
COPY --from=build --chown=1001:1001 /deploy/db/node_modules ./packages/db/node_modules
COPY --from=build --chown=1001:1001 /repo/packages/db/prisma ./packages/db/prisma
COPY --from=build --chown=1001:1001 /repo/packages/db/prisma.config.ts ./packages/db/prisma.config.ts
# Mount points for the writable tmpfs paths Next.js uses under a read-only root (PRD M.7, R.4).
RUN mkdir -p /app/apps/web/.next/cache /app/apps/web/.next/server/route-cache \n && chown -R 1001:1001 /app/apps/web/.next/cache /app/apps/web/.next/server/route-cache
ENV MIGRATIONS_DIR=/app/packages/db/prisma/migrations
USER 1001:1001
EXPOSE 3000
CMD ["node", "apps/web/server.js"]
