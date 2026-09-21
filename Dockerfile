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

COPY --from=build --chown=node:node /app ./
RUN chown node:node /app
ENV HOST=0.0.0.0

USER node
EXPOSE 4321
# `.dockerignore` keeps `.env` out, so the flag finds none here: it is for a checkout.
CMD ["node", "--env-file-if-exists=.env", "tmp/service/server/entry.mjs"]
