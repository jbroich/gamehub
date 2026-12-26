package dev.gamehub.session;

import static org.assertj.core.api.Assertions.assertThat;

import dev.gamehub.support.Browser;
import java.util.UUID;
import org.junit.jupiter.api.Test;

/** Whoever deletes their account takes their name along, but not the results of the others. */
class ParticipantAnonymizationTest extends SessionTest {

    private static void deleteAccount(Browser player) {
        assertThat(player.callApi("DELETE", "/api/v1/me", null).status()).isEqualTo(204);
    }

    /** Looks at everything the module stores, whatever the column is called. */
    private int countReferences(String text) {
        return jdbc.sql("""
                        select count(*) from (
                            select game_session::text as content from session.game_session
                            union all select session_participant::text from session.session_participant
                            union all select join_ticket::text from session.join_ticket) as stored
                        where content like '%' || :text || '%'""").param("text", text).query(Integer.class).single();
    }

    @Test
    void theResultStaysWithoutTheName() {
        var lobby = createReadyLobby(mia, jonas);
        var instance = connectInstance(startRunningGame(mia, lobby));
        instance.submitResult(createResult(instance));
        var ownMember = findOwnMember(getLobby(jonas, lobby));
        var jonasUserId = ownMember.path("userId").asString();
        var jonasName = ownMember.path("displayName").asString();
        assertThat(countReferences(jonasUserId)).isEqualTo(1);
        assertThat(countReferences(jonasName)).isEqualTo(1);

        deleteAccount(jonas);

        var results = getSession(mia, lobby).path("results");
        assertThat(results).hasSize(2);
        assertThat(results.path(0).path("displayName").asString()).startsWith("mia-");
        assertThat(results.path(0).path("score").asInt()).isEqualTo(1200);
        assertThat(results.path(1).has("userId")).isFalse();
        assertThat(results.path(1).has("displayName")).isFalse();
        assertThat(results.path(1).path("placement").asInt()).isEqualTo(2);
        assertThat(countReferences(jonasUserId)).isZero();
        assertThat(countReferences(jonasName)).isZero();
    }

    @Test
    void aRunningGameGoesOn() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        var instance = connectInstance(sessionId);
        var hostPlayerId = instance.findHostPlayerId();
        var code = requestCode(mia, sessionId);
        var miaUserId = getOwnUserId(getLobby(mia, lobby));

        deleteAccount(mia);

        assertThat(countReferences(miaUserId)).isZero();
        assertThat(instance.redeem(code).getCode()).isEqualTo("TICKET_INVALID");
        assertThat(instance.findHostPlayerId()).as("the game still knows them").isEqualTo(hostPlayerId);
        assertThat(instance.getSession()
                        .parseJson()
                        .path("players")
                        .valueStream()
                        .map(player -> player.path("displayName").asString()))
                .contains("Deleted player");
        assertThat(instance.submitResult(createResult(instance)).status()).isEqualTo(200);
        assertThat(getSession(jonas, lobby).path("results")).hasSize(2);
    }

    @Test
    void aNewProfileHasNothingToDoWithTheOldOne() {
        var lobby = createReadyLobby(mia, jonas);
        var sessionId = startRunningGame(mia, lobby);
        deleteAccount(jonas);

        jonas.openLogin();

        assertThat(requestEntry(jonas, sessionId).getCode()).isEqualTo("SESSION_NOT_FOUND");
        assertThat(requestEntry(jonas, UUID.randomUUID().toString()).getCode()).isEqualTo("SESSION_NOT_FOUND");
    }
}
