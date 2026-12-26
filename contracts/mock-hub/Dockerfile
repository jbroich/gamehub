# Build with `contracts` as the context, the mock hub reads the contract itself.

# The dependencies are plain JavaScript, so they are installed once on the
# machine that builds, without emulating the other architecture.
FROM --platform=$BUILDPLATFORM node:24-alpine AS dependencies
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-alpine
WORKDIR /app
COPY --from=dependencies /app/node_modules node_modules
COPY package.json ./
COPY game-api game-api
COPY game-manifest/v1.schema.json game-manifest/
COPY validation validation
COPY mock-hub/src mock-hub/src
USER 1000
EXPOSE 8080 8081
ENTRYPOINT ["node", "/app/mock-hub/src/cli.ts"]
