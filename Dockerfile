# syntax=docker/dockerfile:1

ARG NODE_VERSION=20-alpine
ARG SERVICE_PATH

FROM node:${NODE_VERSION} AS build
ARG SERVICE_PATH
WORKDIR /app

COPY ${SERVICE_PATH}/package.json ${SERVICE_PATH}/package-lock.json ./
RUN npm ci

COPY ${SERVICE_PATH}/tsconfig.json ./
COPY ${SERVICE_PATH}/src ./src
RUN npm run build && npm prune --omit=dev

FROM node:${NODE_VERSION} AS runtime
ENV NODE_ENV=production
WORKDIR /app

RUN chown node:node /app
USER node

COPY --from=build --chown=node:node /app/package.json /app/package-lock.json ./
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist

CMD ["node", "dist/index.js"]
