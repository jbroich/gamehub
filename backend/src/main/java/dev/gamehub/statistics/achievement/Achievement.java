package dev.gamehub.statistics.achievement;

/** What players can achieve in every game. The names are part of the frontend, in both languages. */
public enum Achievement {
    FIRST_SESSION(1, 50),
    FIRST_WIN(1, 50),
    THREE_WINS_IN_A_ROW(3, 100),
    FIVE_WINS_IN_A_ROW(5, 250),
    /** A win against at least five others. */
    BIG_WIN(5, 150),
    THREE_GAMES_PLAYED(3, 100),
    THREE_GAMES_WON(3, 250),
    FIVE_TIMES_SECOND(5, 100),
    TWENTY_FIVE_SESSIONS(25, 200),
    HUNDRED_SESSIONS(100, 500);

    private final int target;
    private final int volts;

    Achievement(int target, int volts) {
        this.target = target;
        this.volts = volts;
    }

    /** The progress at which it is achieved. */
    int getTarget() {
        return target;
    }

    /** What it is worth in the shop. */
    int getVolts() {
        return volts;
    }
}
