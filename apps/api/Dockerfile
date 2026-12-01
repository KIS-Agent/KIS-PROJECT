FROM node:22-alpine AS builder
WORKDIR /app

RUN corepack enable && corepack prepare pnpm@11.28.12 --activate

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/business-rules/package.json packages/business-rules/
COPY packages/database-server/package.json packages/database-server/
COPY apps/api/package.json apps/api/

RUN pnpm install --frozen-lockfile --filter @inventory/api...

COPY packages/shared packages/shared
COPY packages/business-rules packages/business-rules
COPY packages/database-server packages/database-server
COPY apps/api apps/api

RUN pnpm --filter @inventory/shared build \
  && pnpm --filter @inventory/business-rules build \
  && pnpm --filter @inventory/database-server build \
  && pnpm --filter @inventory/api build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder /app/packages/business-rules/package.json ./packages/business-rules/
COPY --from=builder /app/packages/business-rules/dist ./packages/business-rules/dist
COPY --from=builder /app/packages/database-server/package.json ./packages/database-server/
COPY --from=builder /app/packages/database-server/dist ./packages/database-server/dist
COPY --from=builder /app/packages/database-server/node_modules ./packages/database-server/node_modules
COPY --from=builder /app/apps/api/package.json ./apps/api/
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/node_modules ./apps/api/node_modules

EXPOSE 4000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT:-4000}/health || exit 1

CMD ["node", "apps/api/dist/index.js"]
