package dev.gamehub.registry.game;

import dev.gamehub.platform.InvalidField;
import dev.gamehub.platform.ProblemException;
import java.util.List;
import org.springframework.http.HttpStatus;

/** Errors that several services report. */
public final class GameProblems {

    private GameProblems() {}

    public static ProblemException createGameNotFound() {
        return new ProblemException(HttpStatus.NOT_FOUND, "GAME_NOT_FOUND", "This game does not exist");
    }

    public static ProblemException createGameNotPlayable() {
        return new ProblemException(
                HttpStatus.CONFLICT,
                "GAME_NOT_PLAYABLE",
                "This game cannot be played at the moment, choose another one");
    }

    public static ProblemException createVersionNotFound() {
        return new ProblemException(HttpStatus.NOT_FOUND, "VERSION_NOT_FOUND", "This version does not exist");
    }

    public static ProblemException createManifestInvalid(List<InvalidField> invalidFields) {
        return new ProblemException(
                HttpStatus.BAD_REQUEST, "MANIFEST_INVALID", "The manifest is not valid", invalidFields);
    }

    public static ProblemException createManifestInvalid(String field, String message) {
        return createManifestInvalid(List.of(new InvalidField(field, message)));
    }
}
