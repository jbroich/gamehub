package dev.gamehub.user.invitation;

import dev.gamehub.platform.HubProperties;
import dev.gamehub.platform.ProblemException;
import java.net.http.HttpClient;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

/** Creates accounts in Keycloak, which also decides whether a username and a password are good enough. */
@Component
@EnableConfigurationProperties(InvitationProperties.class)
class KeycloakAccounts {

    private static final Logger log = LoggerFactory.getLogger(KeycloakAccounts.class);

    private final HubProperties.Keycloak keycloak;
    private final InvitationProperties properties;
    private final RestClient restClient;

    KeycloakAccounts(HubProperties hubProperties, InvitationProperties properties) {
        this.keycloak = hubProperties.keycloak();
        this.properties = properties;
        var requestFactory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(keycloak.timeout()).build());
        requestFactory.setReadTimeout(keycloak.timeout());
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /** The names are those of Keycloak. */
    private record Account(String username, boolean enabled, List<Credential> credentials) {}

    private record Credential(String type, String value, boolean temporary) {

        /** RestClient writes bodies to the log at level DEBUG, and a password must never end up there. */
        @Override
        public String toString() {
            return "Credential[hidden]";
        }
    }

    /**
     * The password only passes through. It is never stored or logged here.
     *
     * @throws ProblemException if there is no new account, with the reason
     */
    void createAccount(String username, String password) {
        // Keycloak would create an account that nobody can use, instead of applying its own rules.
        if (password.isEmpty()) throw createInvalidPassword();
        try {
            restClient
                    .post()
                    .uri(properties.keycloakAdminUrl() + "/users")
                    .headers(headers -> headers.setBearerAuth(fetchToken()))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new Account(username, true, List.of(new Credential("password", password, false))))
                    .retrieve()
                    .toBodilessEntity();
        } catch (HttpClientErrorException exception) {
            throw explainRefusal(exception);
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    private String fetchToken() {
        var form = new LinkedMultiValueMap<String, String>();
        form.set("grant_type", "client_credentials");
        try {
            return restClient
                    .post()
                    .uri(keycloak.getEndpointUrl("token"))
                    // Not in the form, because RestClient writes bodies to the log at level DEBUG.
                    .headers(headers -> headers.setBasicAuth(properties.clientId(), properties.clientSecret()))
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                    .body(form)
                    .retrieve()
                    .body(JsonNode.class)
                    .path("access_token")
                    .asString();
        } catch (RestClientException exception) {
            // Has nothing to do with what the player entered, not even if Keycloak refuses.
            throw createOutage(exception);
        }
    }

    private static ProblemException explainRefusal(HttpClientErrorException exception) {
        if (exception.getStatusCode().value() == HttpStatus.CONFLICT.value()) {
            return new ProblemException(
                    HttpStatus.CONFLICT, "USERNAME_TAKEN", "Somebody else already has this username");
        }
        if (exception.getStatusCode().value() == HttpStatus.BAD_REQUEST.value()) {
            var answer = exception.getResponseBodyAs(JsonNode.class);
            if (answer != null && answer.path("error").asString("").startsWith("invalidPassword")) {
                return createInvalidPassword();
            }
            return new ProblemException(
                    HttpStatus.BAD_REQUEST,
                    "USERNAME_INVALID",
                    "A username has 3 to 20 characters and no special characters");
        }
        return createOutage(exception);
    }

    private static ProblemException createInvalidPassword() {
        return new ProblemException(
                HttpStatus.BAD_REQUEST,
                "PASSWORD_INVALID",
                "A password has at least 8 characters and is not the username");
    }

    private static ProblemException createOutage(RestClientException exception) {
        log.error("Keycloak did not create an account: {}", exception.getMessage());
        return new ProblemException(
                HttpStatus.SERVICE_UNAVAILABLE, "LOGIN_SERVICE_UNAVAILABLE", "The login service does not answer");
    }
}
