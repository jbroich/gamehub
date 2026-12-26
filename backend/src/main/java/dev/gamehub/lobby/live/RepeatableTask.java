package dev.gamehub.lobby.live;

import java.util.concurrent.Executor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/**
 * Does the same work again and again, but never twice at the same time. Whatever is requested while it is running leads
 * to one more run afterwards, no matter how often. So the last run always sees the newest state.
 */
class RepeatableTask {

    private static final Logger log = LoggerFactory.getLogger(RepeatableTask.class);

    private final Executor executor;
    private final Runnable work;
    private boolean isRunning;
    private boolean isRequestedAgain;

    RepeatableTask(Executor executor, Runnable work) {
        this.executor = executor;
        this.work = work;
    }

    synchronized void requestRun() {
        if (isRunning) {
            isRequestedAgain = true;
            return;
        }
        isRunning = true;
        executor.execute(this::runUntilDone);
    }

    private void runUntilDone() {
        do {
            try {
                work.run();
            } catch (RuntimeException exception) {
                log.error("Could not update a lobby", exception);
            }
        } while (hasToRunAgain());
    }

    private synchronized boolean hasToRunAgain() {
        isRunning = isRequestedAgain;
        isRequestedAgain = false;
        return isRunning;
    }
}
