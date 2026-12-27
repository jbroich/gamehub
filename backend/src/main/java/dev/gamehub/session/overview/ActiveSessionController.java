package dev.gamehub.session.overview;

import java.util.List;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/admin/sessions")
class ActiveSessionController {

    private final ActiveSessionService activeSessionService;

    ActiveSessionController(ActiveSessionService activeSessionService) {
        this.activeSessionService = activeSessionService;
    }

    @GetMapping(produces = MediaType.APPLICATION_JSON_VALUE)
    List<ActiveSession> findActiveSessions() {
        return activeSessionService.findActiveSessions();
    }
}
