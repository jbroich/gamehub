FROM node:24-alpine
WORKDIR /app
COPY server.js .
# Which mistake the game makes, see server.js.
ARG MISTAKE=none
ENV MISTAKE=$MISTAKE
ARG RUN_AS=1000
USER $RUN_AS
CMD ["node", "server.js"]
