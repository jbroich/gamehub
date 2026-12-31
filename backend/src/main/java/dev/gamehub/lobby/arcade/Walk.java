package dev.gamehub.lobby.arcade;

import java.time.Duration;
import java.time.Instant;

/** On a straight line. Whoever stands somewhere has arrived at the target already. */
record Walk(Place start, Place target, Instant startedAt) {

    /** In meters from the entrance: to the right and towards the entrance, because the arcade is behind it. */
    record Place(double x, double z) {

        static final Place ENTRANCE = new Place(0, 0);
    }

    Place locate(Instant now, double walkingSpeed) {
        var distance = Math.hypot(target.x() - start.x(), target.z() - start.z());
        var walked = Duration.between(startedAt, now).toMillis() / 1000.0 * walkingSpeed;
        if (walked >= distance) return target;
        var progress = Math.max(0, walked / distance);
        return new Place(
                start.x() + (target.x() - start.x()) * progress, start.z() + (target.z() - start.z()) * progress);
    }
}
