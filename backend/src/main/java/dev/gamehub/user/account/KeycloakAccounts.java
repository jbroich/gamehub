package dev.gamehub.user.account;

import dev.gamehub.platform.HubProperties;
import dev.gamehub.platform.ProblemException;
import java.net.http.HttpClient;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import tools.jackson.databind.JsonNode;

/** The accounts in Keycloak, which also decides whether a username and a password are good enough. */
@Component
@EnableConfigurationProperties(KeycloakAdminProperties.class)
public class KeycloakAccounts {

    private static final Logger log = LoggerFactory.getLogger(KeycloakAccounts.class);

    private static final String ROLE_MAPPINGS = "/role-mappings/realm";

    private final HubProperties.Keycloak keycloak;
    private final KeycloakAdminProperties properties;
    private final RestClient restClient;

    KeycloakAccounts(HubProperties hubProperties, KeycloakAdminProperties properties) {
        this.keycloak = hubProperties.keycloak();
        this.properties = properties;
        var requestFactory = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(keycloak.timeout()).build());
        requestFactory.setReadTimeout(keycloak.timeout());
        this.restClient = RestClient.builder().requestFactory(requestFactory).build();
    }

    /** More than the GameHub is made for. The list is not divided into pages. */
    private static final int MAX_ACCOUNTS = 500;

    record KeycloakAccount(String keycloakSubject, String username, boolean enabled, AccountRole role) {}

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
     * @param role if Keycloak refuses it, there is no account either
     * @throws ProblemException if there is no new account, with the reason
     */
    public void createAccount(String username, String password, AccountRole role) {
        // Keycloak would create an account that nobody can use, instead of applying its own rules.
        if (password.isEmpty()) throw createInvalidPassword();
        var token = fetchToken();
        var userAddress = createUser(username, password, token);
        var additionalRoles = role.getAdditionalKeycloakRoles();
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
            return getUserAddress(path.substring(path.lastIndexOf('/') + 1));
        } catch (HttpClientErrorException exception) {
            throw explainRefusal(exception);
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    /** Sorted by username. */
    List<KeycloakAccount> findAccounts() {
        var token = fetchToken();
        try {
            return fetchJson(properties.keycloakAdminUrl() + "/users?max=" + MAX_ACCOUNTS, token)
                    .valueStream()
                    // One call for each account, because the hub may not ask who has a role.
                    .map(user -> describeAccount(user, token))
                    .sorted(Comparator.comparing(KeycloakAccount::username))
                    .toList();
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    Optional<KeycloakAccount> findAccount(String username) {
        var token = fetchToken();
        try {
            var users = restClient
                    .get()
                    .uri(properties.keycloakAdminUrl() + "/users?exact=true&username={username}", username)
                    .headers(headers -> headers.setBearerAuth(token))
                    .retrieve()
                    .body(JsonNode.class);
            return users.valueStream().findFirst().map(user -> describeAccount(user, token));
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    KeycloakAccount getAccount(String username) {
        return findAccount(username)
                .orElseThrow(() ->
                        new ProblemException(HttpStatus.NOT_FOUND, "ACCOUNT_NOT_FOUND", "There is no such account"));
    }

    /** Returns nothing if the account was deleted. */
    Optional<String> findUsername(String keycloakSubject) {
        var token = fetchToken();
        try {
            return Optional.of(fetchJson(getUserAddress(keycloakSubject), token)
                    .path("username")
                    .asString());
        } catch (HttpClientErrorException.NotFound exception) {
            return Optional.empty();
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    /**
     * The password only passes through, like the one of a new account. Also ends the logins in Keycloak. Otherwise the
     * hub would not ask for the new password.
     */
    void changePassword(String keycloakSubject, String newPassword) {
        if (newPassword.isEmpty()) throw createInvalidPassword();
        var token = fetchToken();
        var userAddress = getUserAddress(keycloakSubject);
        try {
            restClient
                    .put()
                    .uri(userAddress + "/reset-password")
                    .headers(headers -> headers.setBearerAuth(token))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(new Credential("password", newPassword, false))
                    .retrieve()
                    .toBodilessEntity();
        } catch (HttpClientErrorException exception) {
            throw explainRefusal(exception);
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
        try {
            restClient
                    .post()
                    .uri(userAddress + "/logout")
                    .headers(headers -> headers.setBearerAuth(token))
                    .retrieve()
                    .toBodilessEntity();
            // Whoever forgot their password has probably tried several, and would have to wait now.
            restClient
                    .delete()
                    .uri(properties.keycloakAdminUrl() + "/attack-detection/brute-force/users/" + keycloakSubject)
                    .headers(headers -> headers.setBearerAuth(token))
                    .retrieve()
                    .toBodilessEntity();
        } catch (RestClientException exception) {
            // The new password works already, so the player must not be told that it failed.
            log.error("Keycloak changed a password, but did not finish: {}", exception.getMessage());
        }
    }

    private KeycloakAccount describeAccount(JsonNode user, String token) {
        var keycloakSubject = user.path("id").asString();
        var roleNames = fetchRoles(getUserAddress(keycloakSubject), token).stream()
                .map(role -> role.path("name").asString())
                .collect(Collectors.toSet());
        return new KeycloakAccount(
                keycloakSubject,
                user.path("username").asString(),
                user.path("enabled").asBoolean(),
                AccountRole.of(roleNames));
    }

    /** Safe to repeat. Roles that the hub does not know stay as they are. */
    void changeRole(String keycloakSubject, AccountRole newRole) {
        var token = fetchToken();
        var userAddress = getUserAddress(keycloakSubject);
        var newRoleNames = newRole.getAdditionalKeycloakRoles();
        try {
            var currentRoles = fetchRoles(userAddress, token);
            var superfluousRoles = currentRoles.stream()
                    .filter(role -> isManaged(role) && !newRoleNames.contains(getName(role)))
                    .toList();
            if (!superfluousRoles.isEmpty()) sendRoles(HttpMethod.DELETE, userAddress, superfluousRoles, token);
            var missingRoleNames = new HashSet<>(newRoleNames);
            currentRoles.forEach(role -> missingRoleNames.remove(getName(role)));
            if (!missingRoleNames.isEmpty()) addRoles(userAddress, missingRoleNames, token);
        } catch (RestClientException exception) {
            throw createOutage(exception);
        }
    }

    /** Keycloak has roles of its own as well. */
    private static boolean isManaged(JsonNode role) {
        return AccountRole.ADMIN.getAdditionalKeycloakRoles().contains(getName(role));
    }

    private static String getName(JsonNode role) {
        return role.path("name").asString("");
    }

    private List<JsonNode> fetchRoles(String userAddress, String token) {
        return fetchJson(userAddress + ROLE_MAPPINGS, token).valueStream().toList();
    }

    private JsonNode fetchJson(String address, String token) {
        return restClient
                .get()
                .uri(address)
                .headers(headers -> headers.setBearerAuth(token))
                .retrieve()
                .body(JsonNode.class);
    }

    private String getUserAddress(String keycloakSubject) {
        return properties.keycloakAdminUrl() + "/users/" + keycloakSubject;
    }

    private void sendRoles(HttpMethod method, String userAddress, List<JsonNode> roles, String token) {
        restClient
                .method(method)
                .uri(userAddress + ROLE_MAPPINGS)
                .headers(headers -> headers.setBearerAuth(token))
                .contentType(MediaType.APPLICATION_JSON)
                .body(roles)
                .retrieve()
                .toBodilessEntity();
    }

    private void addRoles(String userAddress, Set<String> roleNames, String token) {
        // Keycloak wants to see the ID of each role as well. This list only contains what the hub may give away.
        var roles = fetchJson(userAddress + ROLE_MAPPINGS + "/available", token)
                .valueStream()
                .filter(role -> roleNames.contains(getName(role)))
                .toList();
        if (roles.size() != roleNames.size()) {
            throw new RestClientException("Keycloak does not offer all of the roles " + roleNames);
        }
        sendRoles(HttpMethod.POST, userAddress, roles, token);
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
        log.error("Keycloak did not do what the hub asked for: {}", exception.getMessage());
        return new ProblemException(
                HttpStatus.SERVICE_UNAVAILABLE, "LOGIN_SERVICE_UNAVAILABLE", "The login service does not answer");
    }
}
