# The smallest game that keeps the contract, for the tests of the orchestrators.
FROM busybox:1.37.0
ARG CONTENT=first
ARG GAME_USER=1000
ARG IS_BROKEN=false
COPY start.sh /start.sh
COPY cgi-bin /www/cgi-bin
RUN echo "$CONTENT" > /www/content && chmod -R a+rx /start.sh /www
# Like a typing error in the command.
RUN if [ "$IS_BROKEN" = "true" ]; then rm /start.sh; fi
USER $GAME_USER
CMD ["/start.sh"]
