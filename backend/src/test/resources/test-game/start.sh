#!/bin/sh
httpd -f -p "$PORT" -h /www &
echo $! > /tmp/httpd.pid
# Ends together with the web server, so that a crash looks like a crash.
wait
exit 1
