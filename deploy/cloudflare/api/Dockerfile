FROM node:22-slim AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/package.json
COPY packages/browser-runtime/package.json ./packages/browser-runtime/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/restaurant/package.json ./apps/restaurant/package.json
COPY apps/hotel/package.json ./apps/hotel/package.json
COPY apps/veranda-hotel/package.json ./apps/veranda-hotel/package.json
COPY apps/backend/db/package.json ./apps/backend/db/package.json
COPY apps/backend/model-router/package.json ./apps/backend/model-router/package.json
COPY apps/backend/api/package.json ./apps/backend/api/package.json
COPY apps/backend/hosted-runtime/package.json ./apps/backend/hosted-runtime/package.json

RUN npm ci --no-audit --no-fund

COPY packages/shared ./packages/shared
COPY apps/backend/db ./apps/backend/db
COPY apps/backend/model-router ./apps/backend/model-router
COPY apps/backend/api ./apps/backend/api

RUN npm --workspace=@agentmesh/shared run build \
 && npm --workspace=@agentmesh/db run build \
 && npm --workspace=@agentmesh/model-router run build \
 && npm --workspace=@agentmesh/api run build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV API_HOST=0.0.0.0
ENV API_PORT=4000

COPY --from=builder /app/package.json /app/package-lock.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/apps/backend/db ./apps/backend/db
COPY --from=builder /app/apps/backend/model-router ./apps/backend/model-router
COPY --from=builder /app/apps/backend/api ./apps/backend/api

RUN mkdir -p /app/data/artifacts

EXPOSE 4000
CMD ["node", "apps/backend/api/dist/server.js"]
