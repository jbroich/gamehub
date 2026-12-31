package dev.gamehub.lobby.arcade;

import dev.gamehub.lobby.arcade.Walk.Place;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/arcade")
class ArcadeController {

    private final ArcadeService arcadeService;

    ArcadeController(ArcadeService arcadeService) {
        this.arcadeService = arcadeService;
    }

    /** From where the player is right now straight to the target. Both are the same for whoever stops. */
    record NewWalk(double x, double z, double targetX, double targetZ) {}

    record NewGesture(@NotNull Gesture gesture) {}

    /** The same as {@code /ws/arcade} sends. */
    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    ArcadeDetails getArcade(Authentication authentication) {
        return arcadeService.getArcade(authentication.getName());
    }

    @PutMapping("/visitors/me/walk")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void startWalk(Authentication authentication, @RequestBody NewWalk newWalk) {
        arcadeService.startWalk(
                authentication.getName(),
                new Place(newWalk.x(), newWalk.z()),
                new Place(newWalk.targetX(), newWalk.targetZ()));
    }

    @PostMapping("/visitors/me/gestures")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void makeGesture(Authentication authentication, @Valid @RequestBody NewGesture newGesture) {
        arcadeService.makeGesture(authentication.getName(), newGesture.gesture());
    }
}
