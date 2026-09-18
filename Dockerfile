# The service and the command line, on any machine that runs containers.
#
# The service build and not the fork's: that one inlines the run it was told about into its HTML,
# so an image carrying it would answer for one subject. `src/rules/container_image.test.ts` rules
# on what may reach a layer.

FROM node:24-alpine AS build

ENV ASTRO_TELEMETRY_DISABLED=1
WORKDIR /app
RUN npm i -g pnpm@12.4.1

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm service:build

FROM node:24-alpine AS serve

WORKDIR /app
RUN npm i -g pnpm@12.4.1

# The whole directory rather than the files the service and the command line each reach: that list
# is the one thing here that would go stale without failing. What it leaves behind is the pnpm
# store, which is the reason there are two stages at all.
COPY --from=build --chown=node:node /app ./

# Its own directory, because `tmp/` is where the service was built to: a volume mounted there to
# keep the database across a restart would cover the server with it.
ENV REBASED_DATABASE=/data/reports.db
# The working directory too, and not only what was copied into it: the command line writes the
# report and the `.env` describing it beside each other, and neither exists to be copied yet.
RUN install -d -o node -g node /data && chown node:node /app
VOLUME /data

# The adapter listens on loopback given nothing, which in a container is nobody. The port is left
# where the service puts it, so the address is the one a checkout serves on.
ENV HOST=0.0.0.0

USER node
EXPOSE 4321
CMD ["node", "tmp/service/server/entry.mjs"]
