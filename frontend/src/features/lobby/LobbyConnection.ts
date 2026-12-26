import {
  createLobbySocketUrl,
  findCurrentLobby,
  HubError,
  type LobbyDetails,
} from "../../api/hub";

/** Why the player is no longer in the lobby. */
export type LobbyEnding =
  | "REMOVED"
  | "CLOSED"
  | "LEFT_ELSEWHERE"
  /** One of the others. It happened while there was no connection. */
  | "UNKNOWN";

export interface LobbyListener {
  handleLobby: (lobby: LobbyDetails) => void;
  /** The last lobby may be outdated. The next one says that all is well. */
  handleInterruption: () => void;
  /** The connection does not try again. */
  handleEnding: (ending: LobbyEnding) => void;
  /** The hub does not know who this is anymore. */
  handleLoginEnded: () => void;
}

/** The codes with which the hub closes a connection. */
const loginCheckCode = 4000;
const endings: Record<number, LobbyEnding> = {
  4001: "REMOVED",
  4002: "CLOSED",
  4003: "LEFT_ELSEWHERE",
};
/** What the browser reports if a connection breaks or is refused. */
const brokenCode = 1006;

const firstLobbyPatience = 5_000;
/**
 * The hub closes every connection after a minute at the latest. One that lasts
 * longer is dead, but the browser has not noticed.
 */
const longestConnection = 90_000;
/** Shorter interruptions are not worth mentioning. */
const interruptionPatience = 2_000;
const shortestPause = 500;
const longestPause = 5_000;

/** Not exactly the same for everyone, or all would come back at once. */
function calculatePause(failedAttempts: number): number {
  const pause = Math.min(shortestPause * 2 ** failedAttempts, longestPause);
  return pause * (0.8 + 0.2 * Math.random());
}

/**
 * Receives the lobby after every change, and connects again until the player is
 * no longer in it. The hub always sends the complete lobby, so nothing has to
 * be made up for after an interruption.
 */
export class LobbyConnection {
  private socket: WebSocket | undefined;
  /** Whether the current socket has already delivered a lobby. */
  private isLive = false;
  private failedAttempts = 0;
  /** Grows with every new socket, to notice that an answer comes too late. */
  private attempt = 0;

  /** Ends a socket that takes too long. */
  private patienceTimer: number | undefined;
  private interruptionTimer: number | undefined;
  private retryTimer: number | undefined;

  constructor(
    private readonly lobbyId: string,
    private readonly listener: LobbyListener,
  ) {}

  start() {
    window.addEventListener("online", this.connectAgain);
    window.addEventListener("offline", this.noticeBreak);
    document.addEventListener("visibilitychange", this.connectIfInterrupted);
    this.expectLobbySoon();
    this.connect();
  }

  stop() {
    window.removeEventListener("online", this.connectAgain);
    window.removeEventListener("offline", this.noticeBreak);
    document.removeEventListener("visibilitychange", this.connectIfInterrupted);
    window.clearTimeout(this.interruptionTimer);
    this.dropSocket();
  }

  private connect() {
    this.dropSocket();
    const socket = new WebSocket(createLobbySocketUrl(this.lobbyId));
    this.socket = socket;
    this.breakAfter(firstLobbyPatience);
    socket.onmessage = (message: MessageEvent<string>) =>
      this.handleLobby(JSON.parse(message.data) as LobbyDetails);
    socket.onclose = (closing) => this.handleClose(closing.code);
  }

  /** Nothing that was started for the old socket has an effect afterwards. */
  private dropSocket() {
    this.attempt++;
    this.isLive = false;
    window.clearTimeout(this.patienceTimer);
    window.clearTimeout(this.retryTimer);
    if (!this.socket) return;
    this.socket.onmessage = null;
    this.socket.onclose = null;
    this.socket.close();
    this.socket = undefined;
  }

  private handleLobby(lobby: LobbyDetails) {
    if (!this.isLive) {
      this.isLive = true;
      this.failedAttempts = 0;
      this.breakAfter(longestConnection);
      window.clearTimeout(this.interruptionTimer);
      this.interruptionTimer = undefined;
    }
    this.listener.handleLobby(lobby);
  }

  private handleClose(code: number) {
    const ending = endings[code];
    if (ending) {
      this.end(ending);
      return;
    }
    const wasLive = this.isLive;
    this.dropSocket();
    this.expectLobbySoon();
    if (!wasLive) void this.findReason();
    else if (code === loginCheckCode) this.connect();
    else this.connectLater();
  }

  /** The browser does not say why the hub did not accept a connection. */
  private async findReason() {
    const failedAttempt = this.attempt;
    // The answer may never come. The next attempt then ignores it.
    this.connectLater(firstLobbyPatience);
    try {
      const currentLobby = await findCurrentLobby();
      if (this.attempt !== failedAttempt) return;
      if (currentLobby?.id !== this.lobbyId) {
        this.end("UNKNOWN");
        return;
      }
    } catch (error) {
      if (this.attempt !== failedAttempt) return;
      if (error instanceof HubError && error.code === "UNAUTHENTICATED") {
        this.listener.handleLoginEnded();
      }
    }
    // Also without a login: if there is one after all, the page stays open.
    this.connectLater();
  }

  private end(ending: LobbyEnding) {
    this.stop();
    this.listener.handleEnding(ending);
  }

  private connectLater(pause = calculatePause(this.failedAttempts++)) {
    window.clearTimeout(this.retryTimer);
    this.retryTimer = window.setTimeout(() => this.connect(), pause);
  }

  // Fields, so that adding and removing a listener use the same function.

  private readonly connectIfInterrupted = () => {
    if (!this.isLive) this.connect();
  };

  /**
   * After a change of the network, for example from Wi-Fi to mobile data, the
   * old connection may be dead without the browser noticing.
   */
  private readonly connectAgain = () => {
    this.expectLobbySoon();
    this.connect();
  };

  private readonly noticeBreak = () => this.handleClose(brokenCode);

  private breakAfter(patience: number) {
    window.clearTimeout(this.patienceTimer);
    this.patienceTimer = window.setTimeout(
      () => this.handleClose(brokenCode),
      patience,
    );
  }

  /** Starts counting with the first of several failed attempts. */
  private expectLobbySoon() {
    this.interruptionTimer ??= window.setTimeout(
      this.listener.handleInterruption,
      interruptionPatience,
    );
  }
}
