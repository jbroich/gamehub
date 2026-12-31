/**
 * The hub closes every connection after a minute at the latest. One that lasts
 * longer is dead, but the browser has not noticed.
 */
const longestConnectionMs = 90_000;
const shortestPauseMs = 1_000;
const longestPauseMs = 30_000;
/** Shorter interruptions are not worth mentioning. */
const interruptionPatienceMs = 4_000;

/**
 * Receives everything the hub sends to an address, and connects again until
 * somebody calls the returned function. Only for connections that anybody who is
 * logged in may open, and on which the hub always sends everything, so that
 * nothing has to be made up for after an interruption.
 *
 * @param handleContent also learns whether it is the first one of a connection
 * @param handleInterruption the last content may be outdated until the next one
 */
export function keepConnected<Content>(
  url: string,
  handleContent: (content: Content, isFirst: boolean) => void,
  handleInterruption: () => void = () => undefined,
): () => void {
  let socket: WebSocket | undefined;
  let timer: number | undefined;
  let interruptionTimer: number | undefined;
  let failedAttempts = 0;

  function disconnect() {
    window.clearTimeout(timer);
    if (!socket) return;
    socket.onmessage = null;
    socket.onclose = null;
    socket.close();
    socket = undefined;
  }

  function connect() {
    disconnect();
    // Starts counting with the first of several failed attempts.
    interruptionTimer ??= window.setTimeout(
      handleInterruption,
      interruptionPatienceMs,
    );
    let isFirst = true;
    socket = new WebSocket(url);
    timer = window.setTimeout(connect, longestConnectionMs);
    socket.onmessage = (message: MessageEvent<string>) => {
      failedAttempts = 0;
      window.clearTimeout(interruptionTimer);
      interruptionTimer = undefined;
      handleContent(JSON.parse(message.data) as Content, isFirst);
      isFirst = false;
    };
    socket.onclose = () => {
      const pause = Math.min(
        shortestPauseMs * 2 ** failedAttempts++,
        longestPauseMs,
      );
      window.clearTimeout(timer);
      // Not exactly the same for everyone, or all would come back at once.
      timer = window.setTimeout(connect, pause * (0.8 + 0.2 * Math.random()));
    };
  }

  function connectIfNecessary() {
    if (socket?.readyState !== WebSocket.OPEN) connect();
  }

  connect();
  // The old connection may be dead without the browser noticing.
  window.addEventListener("online", connect);
  document.addEventListener("visibilitychange", connectIfNecessary);
  return () => {
    window.removeEventListener("online", connect);
    document.removeEventListener("visibilitychange", connectIfNecessary);
    window.clearTimeout(interruptionTimer);
    disconnect();
  };
}
