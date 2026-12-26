package dev.gamehub.orchestrator;

import java.util.UUID;

/** Says which session an instance belongs to. */
public record SessionId(UUID value) {

    /**
     * The name of everything that belongs to the instance. Because it always is the same, a repeated start finds what
     * an earlier one has created.
     */
    public String toInstanceName() {
        return "gs-" + value.toString().replace("-", "");
    }
}
