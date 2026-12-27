# The hub with its frontend, see ADR 009. Build both first, then this with `backend` as the context:
#   (cd frontend && npm ci && npm run build) && (cd backend && ./mvnw package)
#   docker build --tag gamehub:local backend

# eclipse-temurin 21.0.13.1_2-jre-alpine
ARG JAVA=eclipse-temurin@sha256:5d7689f47d670aca766b9503a70bccc2d73b4eb9221ae8f714ae958313c4ce70

# Unpacking gives the same result on every architecture, so it is not emulated.
FROM --platform=$BUILDPLATFORM $JAVA AS unpacked
WORKDIR /unpacked
COPY target/gamehub-backend-*.jar hub.jar
# Starts faster than the packed jar. The libraries are a layer of their own, because they rarely change.
RUN java -Djarmode=tools -jar hub.jar extract --layers --destination layers

FROM $JAVA
WORKDIR /app
COPY --from=unpacked /unpacked/layers/dependencies/ ./
COPY --from=unpacked /unpacked/layers/spring-boot-loader/ ./
COPY --from=unpacked /unpacked/layers/snapshot-dependencies/ ./
COPY --from=unpacked /unpacked/layers/application/ ./
USER 1000
EXPOSE 8080 8081
# Meant for a limit of 768 MiB. Java needs the other half for classes, threads and network buffers.
# Out of memory, the hub ends instead of continuing half broken, and the cluster starts it again.
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=50", "-XX:+ExitOnOutOfMemoryError", "-jar", "hub.jar"]
