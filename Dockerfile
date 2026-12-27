# syntax=docker/dockerfile:1

FROM oven/bun:1.3.14-slim AS bun

FROM node:26-slim AS tools
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

FROM tools AS build
COPY package.json bun.lock .npmrc ./
RUN bun install --frozen-lockfile --ignore-scripts
COPY . .
RUN bun run prepare && bun run build

FROM tools AS production-dependencies
COPY package.json bun.lock .npmrc ./
# Optional peers would bring build tools and other databases' drivers along
RUN bun install --frozen-lockfile --production --omit peer --ignore-scripts

FROM node:26-slim
ENV NODE_ENV=production \
	BODY_SIZE_LIMIT=41M
# For checking songs, their fingerprints and the covers
RUN apt-get update \
	&& apt-get install --yes --no-install-recommends ffmpeg libchromaprint-tools \
	&& rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=production-dependencies /app/node_modules node_modules
COPY --from=build /app/build build
COPY package.json ./
COPY server server
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=20s --retries=5 \
	CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then((r) => process.exit(Number(!r.ok)), () => process.exit(1))"]
CMD ["node", "server/index.js"]
