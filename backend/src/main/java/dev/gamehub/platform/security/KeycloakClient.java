package dev.gamehub.platform.security;

import dev.gamehub.platform.HubProperties;
import java.net.http.HttpClient;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;

/** Calls Keycloak with a time limit, so that its outage does not block the hub. */
@Component
class KeycloakClient {

    private final HubProperties.Keycloak keycloak;
    private final JdkClientHttpRequestFactory requests;

    KeycloakClient(HubProperties properties) {
        keycloak = properties.keycloak();
        requests = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(keycloak.timeout()).build());
        requests.setReadTimeout(keycloak.timeout());
    }

    RestClient.Builder builder() {
        return RestClient.builder().requestFactory(requests);
    }

    /** For parts of Spring Security that do not support RestClient. */
    RestTemplate template() {
        return new RestTemplate(requests);
    }

    /**
     * Ends the login in Keycloak itself. The usual redirect would carry a token through the browser.
     *
     * @throws RestClientException if Keycloak did not confirm it
     */
    void logout(String refreshToken) {
        var form = new LinkedMultiValueMap<String, String>();
        form.set("client_id", keycloak.clientId());
        form.set("client_secret", keycloak.clientSecret());
        form.set("refresh_token", refreshToken);
        builder()
                .build()
                .post()
                .uri(keycloak.endpoint("logout"))
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .body(form)
                .retrieve()
                .toBodilessEntity();
    }
}
