package dev.gamehub.user.invitation;

import dev.gamehub.platform.HubProperties;
import dev.gamehub.platform.ProblemException;
import java.net.http.HttpClient;
import java.util.List;
import java.util.Objects;
import java.util.Set;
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
     * @param additionalRoles names of roles of the realm. Without them, there is no account either.
     * @throws ProblemException if there is no new account, with the reason
     */
    void createAccount(String username, String password, Set<String> additionalRoles) {
        // Keycloak would create an account that nobody can use, instead of applying its own rules.
        if (password.isEmpty()) throw createInvalidPassword();
        var token = fetchToken();
        var userAddress = createUser(username, password, token);
        if (additionalRoles.isEmpty()) return;
        try {
            addRoles(userAddress, additionalRoles, token);
        } catch (RestClientException exception) {
            deleteUser(userAddress, token);
            throw createOutage(exception);
        }
    }

    /** Returns the address of the account in the administration. */
    private String createUser(String username, String password, String token) {
        try {
            var location = restClient
                    .post()
                    .uri(properties.keycloakAdminUrl() + "/users")
                    .headers(headers -> headers.setBearerAuth(token))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new Account(username, true, List.of(new Credential("password", password, false))))
                    .retrieve()
                    .toBodilessEntity()
                    .getHeaders()
                    .getLocation();
            // Only the ID, because Keycloak names the address for admins, which the hub cannot reach.
            var path = Objects.requireNonNull(location).getPath();
            return properties.keycloakAdminUrl() + "/users/" + path.substring(path.lastIndexOf('/') + 1);
        } catch (HttpClientErrorException exception) {
            throw explainRefusal(exception);
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    private void addRoles(String userAddress, Set<String> roleNames, String token) {
        var mappingAddress = userAddress + "/role-mappings/realm";
        // Keycloak wants to see the ID of each role as well. This list only contains what the hub may give away.
        var roles = restClient
                .get()
                .uri(mappingAddress + "/available")
                .headers(headers -> headers.setBearerAuth(token))
                .retrieve()
                .body(JsonNode.class)
                .valueStream()
                .filter(role -> roleNames.contains(role.path("name").asString("")))
                .toList();
        if (roles.size() != roleNames.size()) {
            throw new RestClientException("Keycloak does not offer all of the roles " + roleNames);
        }
        restClient
                .post()
                .uri(mappingAddress)
                .headers(headers -> headers.setBearerAuth(token))
                .contentType(MediaType.APPLICATION_JSON)
                .body(roles)
                .retrieve()
                .toBodilessEntity();
    }

    /** Otherwise the username would be taken when the player tries again. */
    private void deleteUser(String userAddress, String token) {
        try {
            restClient
                    .delete()
                    .uri(userAddress)
                    .headers(headers -> headers.setBearerAuth(token))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            log.error("An account without its roles is left in Keycloak: {}", exception.getMessage());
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
