FROM postgres:17-alpine AS database
COPY docker/pg_hba.conf /etc/lunaria/pg_hba.conf
COPY docker/01-role.sql /docker-entrypoint-initdb.d/01-role.sql
USER postgres

FROM node:26-bookworm-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS dependencies
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev --no-audit --no-fund

FROM base AS build
RUN --mount=type=cache,target=/root/.npm npm ci --no-audit --no-fund
COPY . .
RUN npm run build:server

FROM base AS app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4173
COPY --from=dependencies /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY server server
COPY src/story.ts src/catalog.ts src/engine.ts src/
COPY src/stories src/stories
USER node
EXPOSE 4173
CMD ["node", "server/main.ts"]
