FROM oven/bun:1 AS base
WORKDIR /app

FROM base AS install
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

FROM base
COPY --from=install /app/node_modules ./node_modules
COPY src ./src
COPY public ./public
ENV DATA_DIR=/app/data
EXPOSE 3000
CMD ["bun", "run", "src/index.ts"]
